import type * as THREE from "three";
import { CLIMB_TUNING, ClimbBot, ClimbSim, climbAchievements, type ClimbEvent } from "@supermaze/sim";
import { achievementName } from "../achievements/info.js";
import { unlockAchievements } from "../achievements/store.js";
import { music } from "../audio/music.js";
import { SystemButtons } from "../hud/systemButtons.js";
import { t } from "../i18n/index.js";
import { startLoop } from "../loop.js";
import { isPremium } from "../monetize/premium.js";
import { loadProfile } from "../profile.js";
import { qualityFrame, restartQuality } from "../render/quality.js";
import { ClimbControls, touchFirst } from "./controls.js";
import { ClimbDialog, type DialogButton } from "./dialog.js";
import { wrapDelta } from "./hero.js";
import { ClimbHud } from "./hud.js";
import { CLIMB_LOOK } from "./look.js";
import { zoneThemeId } from "./materials.js";
import { firstTime, loadClimbBest, loadClimbZone, noteClimbZone, saveClimbBest } from "./progress.js";
import { ClimbSound } from "./sound.js";
import { ClimbStage } from "./stage.js";
import { BOON_ICONS, boonName, boonText, floorNumber, zoneName } from "./words.js";

export interface ClimbRunOptions {
  seed?: number | undefined;
  /** Developer aids: start on a zone, or let the bot play. */
  zone?: number | undefined;
  bot?: boolean | undefined;
}

/** One climb on screen. */
interface Climb {
  sim: ClimbSim;
  stage: ClimbStage;
  hud: ClimbHud;
  dialog: ClimbDialog;
  controls: ClimbControls;
  buttons: SystemButtons;
  sound: ClimbSound;
  stop(): void;
}

/**
 * The tower climb's flow (CLAUDE.md section 4.1): where to start, the climb
 * itself, continues, and the end. All rules are the sim's `ClimbSim`; this
 * class feeds it input, draws it and keeps the records.
 */
export class ClimbRun {
  private climb: Climb | null = null;
  private continues = 0;
  private startZone = 0;
  private overAt = 0;
  private asked = false;

  constructor(
    private readonly root: HTMLElement,
    private readonly renderer: THREE.WebGLRenderer,
    private readonly onHome: () => void,
    private readonly options: ClimbRunOptions = {},
  ) {}

  /** A new climb. The full version first picks a zone once a later one has been reached. */
  start(): void {
    const reached = Math.min(loadClimbZone(), CLIMB_TUNING.zones.length - 1);
    const pickZone = isPremium() && reached > 0 && this.options.zone === undefined;
    this.begin(this.options.zone ?? 0, pickZone);
    if (!pickZone) return;
    const per = CLIMB_TUNING.tower.storeysPerZone;
    this.climb?.dialog.zones(
      t("climb.start.title"),
      t("climb.start.note"),
      Array.from({ length: reached + 1 }, (_, z) => ({ name: zoneName(z), sub: t("climb.start.from", { n: floorNumber(z * per) }), run: () => this.begin(z) })),
      { label: t("climb.over.home"), back: true, run: () => this.quit() },
    );
  }

  /** Build the tower and start; `waiting` only shows it behind the zone picker. */
  private begin(zone: number, waiting = false): void {
    this.dispose();
    this.continues = 0;
    this.startZone = zone;
    this.overAt = 0;
    this.asked = false;
    const seed = this.options.seed ?? Date.now() >>> 0;
    const sim = new ClimbSim({ seed, startZone: zone, startOffer: isPremium() && !waiting && !this.options.bot });
    const stage = new ClimbStage(this.renderer, sim, loadProfile().character);
    const hud = new ClimbHud(this.root, sim, loadClimbBest()?.row ?? null);
    const dialog = new ClimbDialog(hud.root);
    const controls = new ClimbControls(hud.root, this.renderer.domElement);
    const buttons = new SystemButtons(hud.root, () => this.quit());
    const sound = new ClimbSound();
    const bot = this.options.bot ? new ClimbBot(sim) : null;
    const resize = () => {
      const w = this.root.clientWidth || window.innerWidth;
      const h = this.root.clientHeight || window.innerHeight;
      this.renderer.setSize(w, h);
      stage.eye.resize(w / h);
    };
    const watch = new ResizeObserver(resize);
    watch.observe(this.root);
    resize();
    stage.eye.sweep();
    restartQuality();
    music.play(`game-${zoneThemeId(zone)}`);

    const from = { x: sim.state.player.x, y: sim.state.player.y, tide: sim.state.tide };
    let carded = false;
    let last = performance.now();
    const stopLoop = startLoop(
      CLIMB_TUNING.tickRate,
      () => {
        const s = sim.state;
        Object.assign(from, { x: s.player.x, y: s.player.y, tide: s.tide });
        const input = bot ? bot.read() : controls.read();
        if (waiting || dialog.open) return;
        // The opening sweep comes first; any press cuts it short.
        if (stage.eye.sweeping) {
          if (controls.touched()) stage.eye.skip();
          return;
        }
        if (!carded) {
          carded = true;
          this.opening(zone);
        }
        if (s.status === "choosing") return this.offer(t(s.tick > 0 ? "climb.choose" : "climb.chooseStart"));
        if (s.status === "over") return this.over();
        for (const e of sim.step(input)) this.react(e);
      },
      (alpha) => {
        const now = performance.now();
        const dt = Math.min(0.1, (now - last) / 1000);
        qualityFrame(this.renderer, (now - last) / 1000);
        last = now;
        const p = sim.state.player;
        const x = from.x + wrapDelta(from.x, p.x) * alpha;
        // A continue moves the climber far in one step: no gliding there.
        const y = Math.abs(p.y - from.y) > 1.5 ? p.y : from.y + (p.y - from.y) * alpha;
        const tide = from.tide + (sim.state.tide - from.tide) * alpha;
        stage.draw(x, y, tide, dt);
        hud.update(y, tide, dt);
        // On a rest ring the tide stays below, however close: no alarm.
        const near = hud.safe ? 0 : Math.max(0, 1 - (y - tide) / CLIMB_LOOK.tide.alarmBelow);
        sound.tide(sim.state.status === "running" ? near : 0);
        music.setRate(near > 0.35 && sim.state.status === "running" ? CLIMB_LOOK.music.alarmRate : 1);
        if (near > 0 && sim.state.tick > 0 && !waiting && firstOnce("tide")) hud.toast(t("climb.first.tide"), 4);
      },
    );
    if (import.meta.env.DEV) Object.assign(window, { climb: sim });
    this.climb = {
      sim,
      stage,
      hud,
      dialog,
      controls,
      buttons,
      sound,
      stop: () => {
        stopLoop();
        watch.disconnect();
      },
    };
  }

  private opening(zone: number): void {
    const { hud } = this.climb!;
    hud.card(zone);
    if (zone > 0) return;
    hud.help(t(touchFirst() ? "climb.touch" : "climb.keys"));
    window.setTimeout(() => hud.help(null), 9000);
  }

  private react(e: ClimbEvent): void {
    const c = this.climb!;
    c.stage.react(e);
    c.sound.play(e);
    const fresh = unlockAchievements(climbAchievements(c.sim, e, { startZone: this.startZone, continues: this.continues }));
    if (fresh.length) c.hud.toast(t("ach.toast", { name: fresh.map(achievementName).join(t("ach.sep")) }), 4);
    if ((e.type === "shard" || e.type === "lamp" || e.type === "key") && firstOnce(e.type)) c.hud.toast(t(`climb.first.${e.type}`), 5);
    if (e.type === "boon") c.hud.toast(t("climb.got", { icon: BOON_ICONS[e.boon], name: boonName(e.boon), text: boonText(e.boon) }), 4);
    if (e.type === "rescued") c.hud.toast(t("climb.rescued"));
    if (e.type === "wallBroken") c.hud.toast(t("climb.wall"), 2);
    if (e.type === "zone") {
      noteClimbZone(e.zone);
      music.play(`game-${zoneThemeId(e.zone)}`);
      if (e.zone !== CLIMB_TUNING.zones.length) c.hud.card(e.zone);
    }
    if (e.type === "summit") c.hud.card(0, t("climb.summit"), t("climb.summitSub"));
  }

  /** The chest's cards; the climb waits. */
  private offer(title: string): void {
    const c = this.climb!;
    c.controls.clear();
    c.dialog.pick(title, c.sim.state.offers, (i) => {
      c.controls.clear();
      for (const e of c.sim.choose(i)) this.react(e);
    });
  }

  /** Swallowed: let it be seen for a moment, then the panel. */
  private over(): void {
    const now = performance.now();
    if (!this.overAt) this.overAt = now;
    if (this.asked || now - this.overAt < 1100) return;
    this.asked = true;
    const c = this.climb!;
    const s = c.sim.state;
    const before = loadClimbBest();
    // Only a climb from the ground counts.
    const counts = this.startZone === 0 && !this.options.bot;
    const record = counts && saveClimbBest({ row: s.best, shards: s.shards });
    const zone = c.sim.zone(s.best);
    const nextZone = (zone + 1) * CLIMB_TUNING.tower.storeysPerZone;
    const lines = [t("climb.over.sub", { zone: zoneName(zone), shards: s.shards })];
    if (!record && before && counts) lines.push(before.row > s.best ? t("climb.over.away", { n: before.row + 1 - s.best }) : t("climb.over.best", { n: floorNumber(before.row) }));
    else lines.push(t("climb.over.next", { n: nextZone - s.best, zone: zoneName(zone + 1) }));
    const left = CLIMB_TUNING.run.maxContinues - this.continues;
    const again: DialogButton = { label: t("climb.over.again"), run: () => this.start() };
    const home: DialogButton = { label: t("climb.over.home"), back: true, run: () => this.quit() };
    const buttons = [home, again];
    if (isPremium() || left > 0) {
      again.primary = false;
      buttons.unshift({ label: isPremium() ? t("climb.over.continueFree") : t("climb.over.continue", { n: left }), primary: true, run: () => this.carryOn() });
    } else {
      again.primary = true;
      buttons.reverse();
      lines.push(t("climb.over.used"));
    }
    c.controls.clear();
    c.dialog.end({ title: t("climb.over.title"), big: t("climb.over.score", { n: floorNumber(s.best) }), lines, record: record ? t("climb.over.record") : undefined }, buttons);
  }

  private carryOn(): void {
    const c = this.climb!;
    this.continues++;
    this.overAt = 0;
    this.asked = false;
    c.controls.clear();
    c.sim.revive();
  }

  private quit(): void {
    const s = this.climb?.sim.state;
    // Leaving mid-climb still keeps how high you got.
    if (s && this.startZone === 0 && !this.options.bot && s.tick > 0) saveClimbBest({ row: s.best, shards: s.shards });
    this.dispose();
    music.play("menu");
    this.onHome();
  }

  dispose(): void {
    const c = this.climb;
    if (!c) return;
    this.climb = null;
    c.stop();
    c.dialog.close();
    c.controls.dispose();
    c.buttons.dispose();
    c.sound.dispose();
    c.hud.dispose();
    c.stage.dispose();
    music.setRate(1);
  }
}

/** `firstTime`, asked of storage once a page: it is called every frame. */
const told = new Set<string>();
function firstOnce(hint: string): boolean {
  if (told.has(hint)) return false;
  told.add(hint);
  return firstTime(hint);
}
