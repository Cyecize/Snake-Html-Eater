export const HUD_CSS = `
:host { all: initial; }
*, *::before, *::after { box-sizing: border-box; }

.layer {
    position: fixed; inset: 0; pointer-events: none;
    font: 13px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, sans-serif;
    color: #e8edf5; -webkit-font-smoothing: antialiased;
}
canvas { position: fixed; left: 0; top: 0; width: 100vw; height: 100vh; pointer-events: none; }

/* ---------------------------------------------------------------- panel */
.panel {
    position: fixed; top: 16px; right: 16px; width: 310px; max-height: calc(100vh - 32px);
    display: flex; flex-direction: column; overflow: hidden;
    background: rgba(15, 20, 30, 0.84); backdrop-filter: blur(12px) saturate(1.4);
    border: 1px solid rgba(255,255,255,0.09); border-radius: 16px;
    box-shadow: 0 18px 50px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.06);
    pointer-events: auto; transition: opacity .25s ease;
    user-select: none;
}
.panel.ghost { opacity: 0.18; pointer-events: none; }
.panel header {
    display: flex; align-items: center; gap: 8px; padding: 10px 10px 10px 14px; cursor: grab;
    background: linear-gradient(135deg, rgba(61,220,132,0.20), rgba(123,97,255,0.16));
    border-bottom: 1px solid rgba(255,255,255,0.07);
}
.panel header:active { cursor: grabbing; }
.logo { font-size: 18px; line-height: 1; }
.title { font-weight: 800; letter-spacing: .2px; flex: 1; font-size: 14px; }
.title small { font-weight: 600; opacity: .55; font-size: 11px; margin-left: 4px; }
.icon-btn {
    all: unset; cursor: pointer; width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center;
    color: #cbd5e1; font-size: 14px; line-height: 1;
}
.icon-btn:hover { background: rgba(255,255,255,0.1); color: #fff; }
.body { overflow-y: auto; padding: 12px 14px 12px; display: flex; flex-direction: column; gap: 12px; }
.panel.collapsed .body { display: none; }

.stats { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.stat { background: rgba(255,255,255,0.05); border-radius: 10px; padding: 7px 10px; }
.stat .label { font-size: 10px; text-transform: uppercase; letter-spacing: .8px; opacity: .55; font-weight: 700; }
.stat .value { font-size: 20px; font-weight: 800; font-variant-numeric: tabular-nums; line-height: 1.2; }
.stat.score .value { color: #3ddc84; }
.stat.best .value { color: #ffd166; }
.speed-dots { display: flex; gap: 3px; margin-top: 7px; }
.speed-dots i { width: 9px; height: 9px; border-radius: 50%; background: rgba(255,255,255,0.15); }
.speed-dots i.on { background: #8af7ff; box-shadow: 0 0 6px rgba(138,247,255,.6); }
.speed-dots.boost i.on { background: #ff6b6b; box-shadow: 0 0 6px rgba(255,107,107,.7); }

.goal { background: rgba(255,255,255,0.05); border-radius: 10px; padding: 9px 10px; }
.goal-top { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.goal-name { font-weight: 800; }
.goal-pct { font-weight: 800; font-variant-numeric: tabular-nums; color: #8af7ff; }
.bar { position: relative; height: 8px; border-radius: 99px; background: rgba(255,255,255,0.1); margin: 7px 0 5px; overflow: hidden; }
.bar .fill { position: absolute; inset: 0 auto 0 0; width: 0; border-radius: 99px;
    background: linear-gradient(90deg, #3ddc84, #8af7ff); transition: width .2s ease; }
.bar .mark { position: absolute; top: -2px; bottom: -2px; width: 2px; background: #ffd166; border-radius: 2px; }
.goal-hint { font-size: 11.5px; opacity: .7; }

table { width: 100%; border-collapse: collapse; font: inherit; color: inherit; font-variant-numeric: tabular-nums; }
th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .8px; opacity: .5; font-weight: 700; padding: 0 4px 5px; }
th.num, td.num { text-align: right; }
tr.tier td { padding: 6px 4px; border-top: 1px solid rgba(255,255,255,0.06); cursor: pointer; }
tr.tier:hover td { background: rgba(255,255,255,0.04); }
tr.tier.locked td { opacity: .45; }
tr.tier.current td:first-child { box-shadow: inset 3px 0 0 #3ddc84; }
tr.tier .name { font-weight: 700; }
tr.tier .status { width: 18px; text-align: center; }
tr.foods td { padding: 0 4px 8px; }
tr.foods[hidden] { display: none; }
.chips { display: flex; flex-wrap: wrap; gap: 4px; }
.chip { font: 600 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; padding: 2px 6px; border-radius: 6px;
    background: rgba(255,255,255,0.07); white-space: nowrap; }
.chip b { color: #3ddc84; margin-left: 4px; }

.section-title { font-size: 10px; text-transform: uppercase; letter-spacing: .8px; opacity: .5; font-weight: 700; margin-bottom: 4px; }
.bites { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; min-height: 20px; }
.bites li { display: flex; align-items: center; gap: 8px; font-size: 12px; animation: slide-in .25s ease; }
.bites li .dot { width: 8px; height: 8px; border-radius: 50%; flex: none; box-shadow: 0 0 0 1px rgba(255,255,255,0.25); }
.bites li .what { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: ui-monospace, Menlo, Consolas, monospace; opacity: .85; }
.bites li .pts { font-weight: 800; color: #3ddc84; }
.bites .empty { opacity: .45; font-size: 12px; }
@keyframes slide-in { from { opacity: 0; transform: translateX(10px); } }

.keys { font-size: 11px; opacity: .6; line-height: 1.6; }
kbd { font: 600 10.5px ui-monospace, Menlo, Consolas, monospace; padding: 1px 5px; border-radius: 5px;
    background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.12); border-bottom-width: 2px; color: #fff; }

/* ---------------------------------------------------------------- screens */
.screen {
    position: fixed; inset: 0; display: grid; place-items: center; pointer-events: none;
    background: radial-gradient(ellipse at center, rgba(8,12,20,0.35), rgba(8,12,20,0.55));
    animation: fade .2s ease;
}
.screen[hidden] { display: none; }
@keyframes fade { from { opacity: 0; } }
.card {
    pointer-events: auto; width: min(460px, calc(100vw - 32px)); text-align: center; padding: 26px 28px 22px;
    background: rgba(15, 20, 30, 0.92); backdrop-filter: blur(14px);
    border: 1px solid rgba(255,255,255,0.1); border-radius: 20px;
    box-shadow: 0 30px 80px rgba(0,0,0,0.5); animation: pop .3s cubic-bezier(.2,1.4,.4,1);
}
@keyframes pop { from { transform: scale(.9); opacity: 0; } }
.card h1 { margin: 0 0 4px; font-size: 28px; font-weight: 900; letter-spacing: -.3px; color: #fff; }
.card h1 .grad { background: linear-gradient(135deg, #3ddc84, #8af7ff 55%, #b39cff); -webkit-background-clip: text; background-clip: text; color: transparent; }
.card h1.bad { background: linear-gradient(135deg, #ff6b6b, #ffb36b); -webkit-background-clip: text; background-clip: text; color: transparent; }
.card .sub { margin: 0 0 16px; opacity: .7; font-size: 14px; }
.card .big { font-size: 46px; font-weight: 900; font-variant-numeric: tabular-nums; color: #3ddc84; line-height: 1.1; }
.card .badge { display: inline-block; margin: 6px 0 2px; padding: 3px 10px; border-radius: 99px; font-weight: 800; font-size: 12px;
    background: #ffd166; color: #3a2a00; animation: pulse 1s ease infinite; }
.card .rules { text-align: left; margin: 0 0 16px; padding: 0; list-style: none; display: grid; gap: 7px; font-size: 13px; }
.card .rules li { display: flex; gap: 10px; align-items: flex-start; }
.card .rules li span:first-child { flex: none; width: 22px; text-align: center; }
.card .controls { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; text-align: left; font-size: 12.5px;
    background: rgba(255,255,255,0.04); border-radius: 12px; padding: 12px 14px; margin-bottom: 18px; }
.card .controls div:nth-child(odd) { text-align: right; white-space: nowrap; }
.card .summary { display: flex; justify-content: center; gap: 18px; margin: 12px 0 18px; font-size: 12px; opacity: .8; }
.card .summary b { display: block; font-size: 18px; color: #fff; }
.actions { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
.btn {
    all: unset; cursor: pointer; padding: 10px 18px; border-radius: 12px; font-weight: 800; font-size: 14px;
    background: rgba(255,255,255,0.08); color: #fff; border: 1px solid rgba(255,255,255,0.12);
}
.btn:hover { background: rgba(255,255,255,0.14); }
.btn.primary { background: linear-gradient(135deg, #3ddc84, #1fa67a); border-color: transparent; color: #04241a;
    box-shadow: 0 8px 24px rgba(61,220,132,0.35); }
.btn.primary:hover { filter: brightness(1.08); }
.btn.pulse { animation: pulse 1.6s ease infinite; }
@keyframes pulse { 50% { transform: scale(1.05); } }

/* ---------------------------------------------------------------- toasts */
.toasts { position: fixed; top: 18px; left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; gap: 8px; align-items: center; }
.toast {
    pointer-events: none; padding: 10px 18px; border-radius: 14px; text-align: center;
    background: rgba(15, 20, 30, 0.9); border: 1px solid rgba(61,220,132,0.5); backdrop-filter: blur(10px);
    box-shadow: 0 12px 34px rgba(0,0,0,0.35); animation: toast-in .35s cubic-bezier(.2,1.4,.4,1), toast-out .4s ease forwards 3.2s;
}
.toast strong { display: block; font-size: 15px; }
.toast span { font-size: 12px; opacity: .75; }
@keyframes toast-in { from { transform: translateY(-16px) scale(.9); opacity: 0; } }
@keyframes toast-out { to { transform: translateY(-10px); opacity: 0; } }
`;
