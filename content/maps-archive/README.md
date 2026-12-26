# 不再使用的地圖

2026-12-26 移除「百鬼夜行」後，它的三張手繪地圖（night-01～03，樓梯與橋是手工加的）保存在這裡，
遊戲與驗證器都不會讀。要用在經典迷宮時：移回 `content/maps/`，刪掉 `modes` 欄位，補上 `difficulty`
與 `supportedParticipants`，再跑 `npm run validate-maps`。`drafter/` 是最初的產生腳本，
重新執行會蓋掉手工修改，只供參考。
