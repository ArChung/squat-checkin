/* 第二季結案報告：季末（11/30 凌晨 3 點後）首頁換成這份報告。
   全部從打卡紀錄即時算，每支手機看到的數字一樣；顧問的結業信來自第 6 週週報（data/reports/w6.json）。 */
(function () {
  const CFG = globalThis.APP_CONFIG;
  const S = CFG.season2;
  const BASE = S.weekBase || 0;
  const WD = ["一", "二", "三", "四", "五", "六", "日"];
  const ORDER = S.teams.reduce((a, t) => a.concat(t.members), []);
  const NAME = {};
  CFG.members.forEach((m) => { NAME[m.id] = m.name; });
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const two = (n) => String(n).padStart(2, "0");
  const teamName = (t) => t.members.map((m) => NAME[m]).join("＋");
  const label = (k) => `${S2.md(k)}（${WD[S2.wd(k)]}）`;
  /* 晚上的時間軸：凌晨 0～3 點記成 24 點以後，才比得出誰最晚 */
  const clock = (ts) => { const [h, m] = S2.hm(ts).split(":").map(Number); return (h < CFG.dayStartHour ? h + 24 : h) * 60 + m; };
  /* 「最多愛心的嗆聲」不挑身體狀況和家裡的事，免得被放大 */
  const SKIP = /感冒|腫|病|痛|燒|咳|吐|藥|醫|單親|累死/;
  const fmtClock = (min) => `${two(Math.floor(min / 60) % 24)}:${two(min % 60)}`;

  function compute(data) {
    const ck = data.checkins || {}, msgs = data.messages || {}, likes = data.likes || {};
    const end = S2.addDays(S2.END, 1);
    const days = Array.from({ length: S.weeks * 7 }, (_, i) => S2.addDays(S.start, i));

    /* 隊伍：每週分數、總分、每週冠軍 */
    const weekly = Array.from({ length: S.weeks }, (_, w) => S2.ranking(ck, w, end));
    const teams = S.teams.map((t) => {
      const ws = weekly.map((rk) => rk.find((x) => x.id === t.id));
      return { t, scores: ws.map((x) => x.score), wins: ws.filter((x) => x.rank === 1).length, total: ws.reduce((s, x) => s + x.score, 0) };
    }).sort((a, b) => b.total - a.total);
    teams.forEach((x, i) => { x.rank = i && x.total === teams[i - 1].total ? teams[i - 1].rank : i + 1; });

    /* 個人 */
    let squats = 0, allDone = 0, cards = 0, misses = 0, taunts = 0, hearts = 0;
    let earliest = null, latest = null;
    days.forEach((k) => { if (ORDER.every((id) => ck[k] && ck[k][id])) allDone++; });
    const people = ORDER.map((id) => {
      const weeks = Array.from({ length: S.weeks }, (_, w) => S2.personWeek(ck, id, w, end));
      const states = weeks.reduce((a, pw) => a.concat(pw.days.map((d) => d.state)), []);
      let streak = 0, run = 0;
      states.forEach((st) => { run = st === "done" || st === "fixed" ? run + 1 : 0; streak = Math.max(streak, run); });
      const mins = [], hours = {};
      let made = 0, early = 0, night = 0;
      days.forEach((k) => {
        const r = ck[k] && ck[k][id];
        if (!r) return;
        squats += r.makeup ? 80 : 40;
        if (r.makeup) made++;
        const ts = Number(r.ts);
        if (!(ts > 1)) return;
        const c = clock(ts);
        mins.push(c);
        const h = Math.floor(c / 60) % 24;
        hours[h] = (hours[h] || 0) + 1;
        if (c < 21 * 60) early++;
        if (c >= 24 * 60) night++;
        if (c >= 5 * 60 && (!earliest || c < earliest.c)) earliest = { c, id, k }; // 凌晨 3～5 點是趕不上換日的補登，不算早
        if (!latest || c > latest.c) latest = { c, id, k };
      });
      mins.sort((a, b) => a - b);
      const median = mins.length ? mins[Math.floor((mins.length - 1) / 2)] : null;
      const topHour = Object.keys(hours).sort((a, b) => hours[b] - hours[a] || a - b)[0];
      let saidN = 0, heartN = 0, best = null;
      days.forEach((k) => {
        const m = msgs[k] && msgs[k][id];
        if (!m || !m.text) return;
        saidN++;
        const n = Object.keys((likes[k] && likes[k][id]) || {}).length;
        heartN += n;
        if (n && !SKIP.test(m.text) && (!best || n > best.n || (n === best.n && k > best.k))) best = { text: m.text, n, k };
      });
      const missed = states.filter((s) => s === "missed").length;
      cards += made; misses += missed; taunts += saidN; hearts += heartN;
      return {
        id, total: weeks.reduce((s, pw) => s + pw.score, 0), scores: weeks.map((pw) => pw.score),
        covered: states.filter((s) => s === "done" || s === "fixed").length,
        stamped: states.filter((s) => s === "done").length,
        made, missed, streak, early, night, median, topHour: topHour == null ? null : Number(topHour),
        saidN, heartN, best
      };
    });

    /* 小獎項：只看數字，同分就一起得獎 */
    const award = (title, key, unit, pick) => {
      const top = Math.max(...people.map((p) => p[key]));
      if (!(top > 0)) return null;
      return { title, who: people.filter((p) => p[key] === top).map((p) => p.id), value: top, unit, note: pick };
    };
    const awards = [
      award("早鳥王", "early", "次", "晚上 9 點前蓋章最多次"),
      award("夜貓王", "night", "次", "過了午夜才蓋章最多次"),
      award("連蹲王", "streak", "天", "連續沒被扣分最久"),
      award("補蹲卡大師", "made", "張", "補蹲卡用最多"),
      award("嗆聲王", "saidN", "則", "嗆聲最多"),
      award("愛心王", "heartN", "顆", "收到最多愛心")
    ].filter(Boolean);

    return { teams, weekly, people, awards, squats, allDone, cards, misses, taunts, hearts, earliest, latest, days: days.length };
  }

  function html(data, o) {
    const R = compute(data);
    const champ = R.teams.filter((x) => x.rank === 1);
    const signs = (o.horo && o.horo.signs) || {};
    const letters = (o.w6 && o.w6.people) || null;
    const me = o.me;

    const cover = `<section class="fr-cover">
      <p class="kicker">Season 2 Final Report</p>
      <h2 class="fr-title">第二季<br>結案報告</h2>
      <p class="fr-period">${S2.md(S.start).replace("/", ".")} — ${S2.md(S2.END).replace("/", ".")}・六週・三隊</p>
      <div class="fr-champ">
        <span class="seal v fr-champ-seal" aria-hidden="true"><b>冠軍</b></span>
        <div><p class="fr-champ-label">季冠軍</p>
          <p class="fr-champ-name">${champ.map((x) => esc(teamName(x.t))).join("<br>")}</p>
          <p class="fr-champ-total"><b>${champ[0].total}</b> 分</p></div>
      </div>
    </section>`;

    const head = `<div class="fr-row fr-head" aria-hidden="true"><span></span>${R.weekly.map((_, w) => `<span>W${w + 1}</span>`).join("")}<span>合計</span></div>`;
    const rows = R.teams.map((x) => `<div class="fr-row ${x.t.members.indexOf(me) >= 0 ? "mine" : ""}" style="--tint:${x.t.color}">
      <span class="fr-team"><i>${two(x.rank)}</i>${esc(teamName(x.t))}</span>
      ${x.scores.map((s, w) => `<span class="fr-w ${R.weekly[w].find((y) => y.id === x.t.id).rank === 1 ? "win" : ""}">${s}</span>`).join("")}
      <span class="fr-total">${x.total}</span></div>`).join("");
    const table = `<section class="fr-block"><p class="blk-label">六週總分</p>
      <div class="fr-table" role="table">${head}${rows}</div>
      <p class="fr-note">朱紅格＝那週第一名・每週滿分 ${BASE * 2}</p></section>`;

    const tile = (v, l, s) => `<div class="fr-tile"><b>${v}</b><span>${l}</span>${s ? `<small>${s}</small>` : ""}</div>`;
    const who = (p) => p ? `${esc(NAME[p.id])}・${label(p.k)}` : "";
    const stats = `<section class="fr-block"><p class="blk-label">數據總覽</p><div class="fr-tiles">
      ${tile(R.squats.toLocaleString("en-US"), "下深蹲", "六個人六週加起來")}
      ${tile(`${R.allDone}<small>/${R.days}</small>`, "天全員達成")}
      ${tile(R.cards, "張補蹲卡", "用來把分數撿回來")}
      ${tile(R.misses, "次被扣分")}
      ${R.earliest ? tile(fmtClock(R.earliest.c), "最早蓋章", who(R.earliest)) : ""}
      ${R.latest ? tile(fmtClock(R.latest.c), "最晚蓋章", who(R.latest)) : ""}
      ${tile(R.taunts, "則嗆聲", `收到 ${R.hearts} 顆愛心`)}
    </div></section>`;

    const awards = `<section class="fr-block"><p class="blk-label">小獎項</p><ol class="fr-awards">
      ${R.awards.map((a) => `<li><span class="fr-a-title">${a.title}</span><span class="fr-a-who">${a.who.map((id) => esc(NAME[id])).join("、")}</span><span class="fr-a-val"><b>${a.value}</b>${a.unit}</span><small>${a.note}</small></li>`).join("")}
    </ol></section>`;

    const card = (p) => {
      const L = letters && letters[p.id];
      const hourLabel = p.topHour == null ? "—" : `${p.topHour} 點檔`;
      return `<article class="fr-card ${p.id === me ? "mine" : ""}" id="fr-${p.id}">
        <header><h3>${esc(NAME[p.id])}</h3><span>${esc(signs[p.id] || "")}</span><b>${p.total}<small>分</small></b></header>
        <ol class="fr-weeks">${p.scores.map((s, w) => `<li class="${s < BASE ? "neg" : ""}"><span>W${w + 1}</span>${s}</li>`).join("")}</ol>
        <dl class="fr-facts">
          <div><dt>有蹲</dt><dd>${p.covered} 天${p.made ? `（補回 ${p.made}）` : ""}</dd></div>
          <div><dt>最長連續</dt><dd>${p.streak} 天</dd></div>
          <div><dt>最常蓋章</dt><dd>${hourLabel}</dd></div>
          <div><dt>中位數</dt><dd>${p.median == null ? "—" : fmtClock(p.median)}</dd></div>
        </dl>
        ${p.best ? `<p class="fr-best">「${esc(p.best.text)}」<span>×${p.best.n} 顆愛心・${label(p.best.k)}</span></p>` : ""}
        ${L ? `<div class="fr-letter"><p class="blk-label">顧問的結業信</p><p>${esc(L.letter)}</p>
          <a href="week.html?w=${o.w6.week}&p=${p.id}">看第 ${o.w6.week} 週週報 →</a></div>`
          : `<p class="fr-wait">顧問的結業信 11/30 凌晨送到</p>`}
      </article>`;
    };
    const cards = `<section class="fr-block"><p class="blk-label">每個人</p>${R.people.map(card).join("")}</section>`;

    return cover + table + stats + awards + cards;
  }

  globalThis.S2Final = { compute, html };
})();
