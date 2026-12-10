// 記事管理から公開した記事の表示。公開ページと管理画面のプレビューで同じ描画を使う。
// 本文は、サーバーが「読める」と判定して返したときだけ手元にある。画面側で隠しているわけではない。
import {premiumPrice} from './plans.mjs';
import * as backend from './backend.mjs';
import {horseBadge, horseProse, frameLegend, frameFor, frameColours} from './frames.mjs';
import {hologramMedia} from './hologram-media.mjs';

export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export const types = {
  solid: {persona: 'ojisan', name: '本命・的中重視', mark: '本命'},
  longshot: {persona: 'ren', name: '穴馬・高配当狙い', mark: '穴馬'},
  data: {persona: 'zero', name: 'データ分析', mark: '比較'}
};
const typeOf = p => types[p?.type] || {persona: 'ojisan', name: '予想タイプ未設定', mark: '—'};
const yen = n => Number.isFinite(Number(n)) ? Number(n).toLocaleString('ja-JP') + '円' : '—';
const weekday = ['日', '月', '火', '水', '木', '金', '土'];
export function dateLabel(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  if (!m) return '日付未設定';
  return `${Number(m[2])}/${Number(m[3])}（${weekday[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()]}）`;
}
export function timeLabel(value) {
  if (!value) return '';
  const local = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})$/.exec(String(value));
  if (local) return `${Number(local[2])}/${Number(local[3])} ${local[4]}`;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const j = new Date(d.getTime() + 9 * 3600e3);
  return `${j.getUTCMonth() + 1}/${j.getUTCDate()} ${String(j.getUTCHours()).padStart(2, '0')}:${String(j.getUTCMinutes()).padStart(2, '0')}`;
}
export const raceLabel = p => `${p?.venue || '会場未設定'} ${p?.race_number ? p.race_number + 'R' : ''}`.trim();
export const courseLabel = p => p?.surface && p?.distance_m ? `${p.surface} ${Number(p.distance_m).toLocaleString('ja-JP')}m` : '距離・馬場は未設定';
const marketLabel = p => p?.market === 'local' ? '地方競馬' : '中央競馬';

// 馬番・枠番・馬名は、その記事に登録された出走情報だけから引く（馬番と枠番を混同しない）。
const raceOf = body => ({draw: {source: 'managed', entries: (Array.isArray(body?.horses) ? body.horses : [])
  .filter(h => Number.isInteger(h?.number)).map(h => ({horse: h.number, frame: h.frame, name: h.name}))}});
const prose = (race, text) => horseProse(race, esc(text)).replace(/\n+/g, '<br>');
const heading = (n, t) => `<h2 class="oj-heading"><span>${n}</span>${t}</h2>`;

// 記事ごとの見出し画像。会場・レース番号・コース・日付・タイプ・区分から自動で組み立てる（設定や画像の用意は不要）。
// 背景は予想タイプと選択中のデザインに合わせた写真（member.css の --mg-photo）。文字は画像に焼き込まず、記事の内容と必ず一致させる。
// 有料記事のうち「上位」の区分かどうか。区分が無い記事は通常として扱う。
export const isPremium = p => p?.access === 'paid' && p?.tier === 'premium';

export function eyecatch(p, className = 'baked-banner') {
  const t = typeOf(p), kind = p?.access === 'paid' ? (isPremium(p) ? '上位版' : '詳細分析') : '無料予想', day = p?.race_date ? dateLabel(p.race_date) : '';
  const label = `${day ? day + '・' : ''}${raceLabel(p)}・${courseLabel(p)}・${t.name}・${kind}`;
  const venue = String(p?.venue || '会場');
  const art = `<span class="mg-eyecatch${venue.length > 3 ? ' mg-eye-long' : ''}" role="img" aria-label="${esc(label)}"><span class="mg-eye-kind">${day ? `<i>${day}</i>` : ''}${kind}</span><span class="mg-eye-race"><b>${esc(venue)}</b><em>${p?.race_number ? esc(p.race_number) + 'R' : '—'}</em></span><span class="mg-eye-course">${esc(courseLabel(p))}</span><span class="mg-eye-type">${t.name}</span></span>`;
  return hologramMedia(art, `${className} race-specific-art type-race-art mg-art`, t.persona);
}

// タイプ別のイメージ写真（公開サイト用）。文字は重ねない。飾りなので読み上げ対象にしない。
// 本命＝レース、穴馬＝パドック、データ＝机の上。写真は生成したイメージで、実在のレースの記録ではない（フッターと「このサイトについて」に明記）。
const photos = {ojisan: 'race', ren: 'paddock', zero: 'desk'};
// バナーの背景（2026-12-09 ユーザー指示：見本のような雰囲気に、データ分析も馬の写真に）。
// 本命＝夜のレース、穴馬＝土を蹴る暗い金茶のレース、データ＝夜のパドックの馬。いずれも既存の生成イメージ。
const bannerPhotos = {ojisan: ['07-race', '11-race'], ren: ['10-race', '10-paddock'], zero: ['07-paddock', '11-paddock']};
// 無料記事は、明るい昼の写真＋緑と白（2026-12-09 ユーザーが見本3案からAを選択）。有料は暗い写真＋金色のまま。
const freePhotos = {ojisan: ['04-race', '12-race'], ren: ['04-paddock', '14-paddock', '14-gate'], zero: ['12-paddock', '14-track', '14-profile']};
// 同じタイプの記事に同じ写真が並びにくいよう、レース（日付・競馬場・番号）ごとに決まった1枚を選ぶ。開くたびに変わることはない。
export function bannerPhoto(p) {
  const list = (p?.access !== 'paid' ? freePhotos : bannerPhotos)[typeOf(p).persona] || bannerPhotos.ojisan;
  const key = `${p?.race_date || ''}${p?.venue || ''}${p?.race_number || ''}`;
  let h = 0; for (const ch of key) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return list[h % list.length];
}
export function typePhoto(p, where = '') {
  const file = photos[typeOf(p).persona] || photos.ojisan;
  return `<img class="mg-photo${where ? ' mg-photo-' + where : ''}" src="assets/opt/04-${file}.jpg" alt="" width="800" height="533" loading="lazy" decoding="async">`;
}

// 記事ごとのバナー（公開サイト用）。2026-12-09 のユーザー指示（添付の見本）による。
// 暗くした写真の上に、レース名を金色で大きく、その下に日付・競馬場・レース番号を出す。
// 文字は記事の登録内容から自動で作る。的中額・あおり文句など、記事に無い内容は載せない。
const wd = ['日', '月', '火', '水', '木', '金', '土'];
export function bannerText(p) {
  const venue = String(p?.venue || '').trim(), n = p?.race_number ? `${p.race_number}R` : '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(p?.race_date || ''));
  const date = m ? `${m[1]}年${+m[2]}月${+m[3]}日（${wd[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()]}）` : '';
  const place = venue ? (/競馬場$/.test(venue) ? venue : venue + '競馬場') : '';
  const name = String(p?.race_name || '').trim();
  const race = `${name || `${venue}${n}` || 'レース'}予想`, copy = String(p?.banner_copy || '').trim().slice(0, 20);
  // 見出し文（編集者が入力）があればそれを大きく出し、レース名は上に小さく添える。
  return {title: copy || race, over: copy ? race : '', sub: [date, [place, n].filter(Boolean).join('・')].filter(Boolean).join('｜'), kind: p?.access === 'paid' ? '有料予想' : '無料予想'};
}
export function raceBanner(p, where = '') {
  const t = typeOf(p), b = bannerText(p), free = p?.access !== 'paid', file = bannerPhoto(p);
  // 題名が長いほど字を小さくして1行に収める（半角は0.6字として数える）。
  // 無料は「左に文字、右に写真」（2026-12-10 ユーザー指示：馬の顔と文字を重ねない）。文字の幅が半分になるので、長い題名は2行にする。
  const em = [...b.title].reduce((s, ch) => s + (/[ -~]/.test(ch) ? 0.6 : 1), 0), two = free && em > 8;
  const size = (free ? Math.max(4.6, Math.min(two ? 7 : 9.5, 49 / (two ? Math.ceil(em / 2) : em))) : Math.max(5, Math.min(13, 88 / em))).toFixed(1);
  return `<span class="mg-banner${free ? ' mg-bn-free' : ''}${two ? ' mg-bn-two' : ''}${where ? ' mg-banner-' + where : ''}" data-persona="${t.persona}" data-photo="${file}" role="img" aria-label="${esc(`${b.over ? b.over + '　' : ''}${b.title}　${b.sub}　${b.kind}・${t.name}`)}"><img src="assets/opt/${file}.jpg" alt="" width="800" height="533" loading="lazy" decoding="async">${free ? '<span class="mg-bn-badge">無料</span>' : ''}<span class="mg-bn-chip"><i></i>${free ? '' : b.kind + '・'}${t.name}</span>${b.over ? `<span class="mg-bn-over">${esc(b.over)}</span>` : ''}<span class="mg-bn-title" style="font-size:${size}cqw">${esc(b.title)}</span>${b.sub ? `<span class="mg-bn-sub">${esc(b.sub)}</span>` : ''}</span>`;
}

export function articleCard(item) {
  const p = item.public, t = typeOf(p), paid = p.access === 'paid';
  const result = ({hit: '的中', miss: '不的中', pending: '結果確認中', cancel: '未提供'})[item.result] || '';
  return `<button class="catalog-card type-race-card ${paid ? 'catalog-paid' : 'catalog-free'}" data-persona="${t.persona}" data-go="article/${esc(item.id)}"><span class="catalog-status"><span class="badge ${paid ? (item.readable ? 'owned' : '') : 'free'}">${paid ? (item.readable ? '閲覧できます' : isPremium(p) ? '有料・上位版' : '有料・単発') : '無料情報'}</span><span>${dateLabel(p.race_date)} ${result || '公開中'}</span></span>${eyecatch(p, 'baked-race-art')}<span class="cast-strip" data-persona="${t.persona}"><span class="type-mark" data-persona="${t.persona}" aria-hidden="true">${t.mark}</span><span><small>予想タイプ</small><b>${t.name}</b></span><em>提携予想家</em></span><span class="catalog-race-copy"><strong>${esc(raceLabel(p))}</strong><span class="race-course-line">${esc(courseLabel(p))}</span><span>${esc(p.title)}</span></span>${raceBanner(p, 'card')}<span class="catalog-data catalog-data4"><span>券種 <b>${esc(p.ticket_type || '—')}</b></span><span>点数 <b>${p.points || 0}点</b></span><span>予算の目安 <b>${p.budget_jpy ? Number(p.budget_jpy).toLocaleString('ja-JP') + '円' : '—'}</b></span><span>発走 <b>${esc(p.post_time || '—')}</b></span></span><span class="catalog-action">${paid && !item.readable ? '内容を確認する' : '予想を読む'} →</span></button>`;
}

function ticket(p, body, race, price) {
  const bets = Array.isArray(body?.bets) ? body.bets : [];
  return `<section class="betting-section"><div class="ticket"><div class="ticket-top"><b>買い目のご案内</b><span>買い目・予算</span></div><div><span>券種</span><b>${esc(p.ticket_type)}・${p.points}点</b></div><div class="picks"><span>組み合わせ</span><b class="bet-pairs">${bets.map(bet => `<span class="bet-pair">${bet.map(n => horseBadge(race, n)).join('<span aria-hidden="true">－</span>')}</span>`).join('')}</b></div><div><span>点数 × 1点の金額</span><b>${p.points}点 × ${yen(p.unit_amount)}</b></div><div class="total"><span>馬券代の目安</span><strong>${Number(p.budget_jpy || 0).toLocaleString('ja-JP')}<small>円</small></strong></div><div><span>情報料</span><b>${p.access === 'paid' ? (isPremium(p) ? `上位版 ${premiumPrice}（設定案）` : `単品 ${yen(price?.amount_jpy)}（${esc(price?.note || '設定案')}）`) : '0円'}</b></div></div><p class="small">金額は利用例です。馬券代は情報料と別です。</p>${frameLegend(race)}</section>`;
}

function historyBlock(a) {
  const revisions = a.revisions || [];
  if (!revisions.length) return '';
  return `<section class="mg-history">${heading('記録', '公開・更新の履歴。')}<ol>${revisions.map(r => `<li><b>${r.no === 1 ? '公開' : '改訂'} 第${r.no}版</b><span>${timeLabel(r.at)}${r.after_post_time ? ' ／ <strong>発走後の更新</strong>' : ''}</span>${r.reason ? `<p>理由：${esc(r.reason)}</p>` : ''}${a.id && r.no !== a.revision_no ? `<button type="button" class="text-button" data-mg-revision="${r.no}">この版の内容を見る</button>` : ''}</li>`).join('')}</ol><p class="small">公開した版はすべて保存しています。結果のあとで事前の予想を書き換えることはありません。</p><div id="mg-revision-view" tabindex="-1"></div></section>`;
}
function resultBlock(a) {
  const r = a.result;
  if (!r) return '';
  const label = ({hit: '的中', miss: '不的中', pending: '結果確認中', cancel: '未提供'})[r.status];
  const settled = ['hit', 'miss'].includes(r.status);
  return `<section class="result-receipt ${esc(r.status)} mg-result">${heading('結果', '結果と振り返り。')}<div class="result-status">${label}</div>${settled ? `<div class="summary-row"><span>想定馬券代</span><b>${yen(r.stake_jpy)}</b></div><div class="summary-row"><span>払戻額</span><b>${yen(r.payout_jpy)}</b></div><div class="summary-row"><span>馬券代のみの差引</span><b>${r.payout_jpy - r.stake_jpy >= 0 ? '+' : '−'}${yen(Math.abs(r.payout_jpy - r.stake_jpy))}</b></div><p class="small">掲載した買い目を目安の金額で購入した場合の計算です。情報料は含みません。</p>` : `<p>${r.status === 'pending' ? '結果の確認後に更新します。' : '提供を見送りました。結果の集計には含めません。'}</p>`}${r.recap ? `<div class="copy-box"><b>振り返り</b><p>${esc(r.recap).replace(/\n+/g, '<br>')}</p></div>` : ''}</section>`;
}

function bodyHtml(a, race) {
  const p = a.public, b = a.body, paid = p.access === 'paid';
  const reasons = (b.reasons || []).filter(x => String(x || '').trim());
  const horses = (b.horses || []).filter(h => Number.isInteger(h?.number));
  const refs = (b.references || []).filter(x => String(x?.text || '').trim());
  const extra = [['想定展開', b.scenario], ['選んだ馬の比較', b.comparison], ['有力候補を外した理由', b.excluded], ['想定が崩れる条件', b.break_conditions]].filter(([, text]) => String(text || '').trim());
  let n = 0;
  const no = () => String(++n).padStart(2, '0');
  return `<div class="oj-summary"><div><span>30秒でわかる</span><b>今回の見立て</b></div><p>${prose(race, b.conclusion)}</p><small id="article-risk" tabindex="-1">懸念：${prose(race, b.concern)}</small></div>
    <section id="article-budget" tabindex="-1">${heading(no(), '買い目と予算を、確認。')}${ticket(p, b, race, a.price)}</section>
    <section id="article-reasons" tabindex="-1">${heading(no(), '選んだ理由。')}<ol class="mg-reasons">${reasons.map(r => `<li>${prose(race, r)}</li>`).join('')}</ol></section>
    ${horses.length ? `<section>${heading(no(), '馬ごとの理由と懸念。')}<p class="horse-tap-guide">馬名をタップすると、選んだ理由と懸念点を確認できます。</p><div class="mg-horses">${horses.map(h => horseBadge(race, h.number)).join('')}</div></section>` : ''}
    ${paid && extra.length ? `<section>${heading(no(), '詳しい分析。')}${extra.map(([t, text]) => `<div class="copy-box"><b>${t}</b><p>${prose(race, text)}</p></div>`).join('')}</section>` : ''}
    ${refs.length ? `<section class="mg-refs">${heading(no(), '参考にした事実・資料。')}<ul>${refs.map(x => `<li>${esc(x.text)}${x.checked_at ? `<small>確認 ${timeLabel(x.checked_at)}</small>` : ''}</li>`).join('')}</ul></section>` : ''}`;
}

function lockedHtml(a, c) {
  const p = a.public, next = `article/${a.id}`;
  const closed = a.sales_open === false && !!p.sales_close_at, payable = !!backend.paymentUrl && !isPremium(p);
  return `<div class="oj-price"><div><span>${isPremium(p) ? '上位版・この1レースの情報料' : 'この1レースの情報料'}</span>${isPremium(p) ? `<strong class="mg-premium-price">${premiumPrice}</strong><small>税込・設定案（値段は未確定）</small>` : `<strong>${Number(a.price?.amount_jpy || 0).toLocaleString('ja-JP')}<small>円</small></strong><small>税込・${esc(a.price?.note || '設定案')}</small>`}</div><ul><li>単発購入</li><li>自動更新なし</li><li>馬券代は別</li></ul></div>
    ${heading('01', '購入前に確認できること。')}
    <dl class="oj-terms"><div><dt>対象レース</dt><dd>${esc(raceLabel(p))}<small>${dateLabel(p.race_date)}</small></dd></div><div><dt>コース</dt><dd>${esc(courseLabel(p))}</dd></div><div><dt>発走</dt><dd>${esc(p.post_time)}</dd></div><div><dt>券種・点数</dt><dd>${esc(p.ticket_type)}・${p.points}点</dd></div><div><dt>馬券代の目安</dt><dd>${yen(p.budget_jpy)}<small>${p.points}点 × ${yen(p.unit_amount)}</small></dd></div><div><dt>販売締切</dt><dd>${timeLabel(p.sales_close_at) || '—'}</dd></div></dl>
    ${p.viewpoints ? `<div class="copy-box"><b>選定の着眼点</b><p>${esc(p.viewpoints).replace(/\n+/g, '<br>')}</p></div>` : ''}
    ${heading('02', '購入後に読める内容。')}
    <ul class="check-list"><li>買い目・点数・1点ごとの金額</li><li>30秒で読める結論と最大の懸念</li><li>選定理由、馬ごとの理由と懸念</li><li>想定展開・候補比較・外した理由・崩れる条件</li><li>結果と振り返り、公開・更新の履歴</li></ul>
    <p class="oj-micro">高い料金ほど当たりやすい、という商品ではありません。的中や利益を保証しません。</p>
    ${closed ? `<div class="oj-caution mg-locked" role="note"><b>販売は終了しました</b><p>購入済みの方は、ログインすると全文を読めます。</p></div>`
      : payable ? `<div class="oj-caution mg-locked" role="note"><b>お支払いは決済代行会社のページで行います</b><p>クレジットカードと銀行振込に対応しています。お支払いの確認後に、全文を読めるようになります。</p></div>`
      : `<div class="oj-caution mg-locked" role="note"><b>決済は準備中です</b><p>まだ購入できません。決済の接続後、この画面から購入できるようになります。課金は発生しません。</p></div>`}
    ${c.preview || closed || isPremium(p) ? '' : `<button class="${payable ? 'cta-green' : 'secondary'} mg-pay" ${a.signed_in ? 'data-go' : 'data-auth'}="pay/${esc(a.id)}">${payable ? 'お支払いへ進む' : 'お支払い方法を確認する'}${c.icon('arrow')}</button>`}
    ${c.preview ? '' : a.signed_in ? `<p class="small">ログイン中のアカウントには、この記事の閲覧権限がありません。</p>` : `<button class="secondary" data-auth="${esc(next)}" data-auth-mode="signin">購入済みの方はログイン${c.icon('arrow')}</button><p class="small">ログイン後、この記事に戻ります。</p>`}`;
}

// a = {id, public, body|null, locked, signed_in, revision_no, revisions, result, price, sales_open}
export function renderArticle(a, c) {
  const p = a.public || {}, t = typeOf(p), paid = p.access === 'paid', race = raceOf(a.body);
  const state = paid ? (a.locked ? (isPremium(p) ? '有料・上位版' : '有料・詳細分析') : '閲覧できます') : '無料予想';
  return `<article class="oj-page oj-article analysis-article mg-article" data-persona="${t.persona}" data-mg-article="${esc(a.id || '')}"><div class="oj-body">
    <div class="oj-section-label"><span>${state}</span><b>${marketLabel(p)}・${t.name}</b></div>
    ${eyecatch(p)}
    <header class="oj-article-title"><p>${dateLabel(p.race_date)} · ${esc(raceLabel(p))} · ${esc(courseLabel(p))}${p.race_name ? ' · ' + esc(p.race_name) : ''}</p><h1>${esc(p.title) || 'タイトル未入力'}</h1><div><span>${esc(p.ticket_type || '券種')}${p.points || 0}点</span><span>${paid ? (isPremium(p) ? '上位版' : '有料分析') : '情報料0円'}</span><span>発走 ${esc(p.post_time || '—')}</span></div></header>
    ${raceBanner(p, 'article')}
    <div class="cast-strip" data-persona="${t.persona}"><span class="type-mark" data-persona="${t.persona}" aria-hidden="true">${t.mark}</span><span><small>予想タイプ</small><b>${t.name}</b></span><em>予想提供：提携予想家</em></div>
    <p class="analysis-lead">${esc(p.summary).replace(/\n+/g, '<br>')}</p>
    ${a.locked || !a.body ? lockedHtml(a, c) : bodyHtml(a, race)}
    ${resultBlock(a)}${historyBlock(a)}
    <p class="oj-micro">馬券代と情報料は別です。20歳以上の方向け。的中や利益を保証するものではありません。</p>
    </div></article>`;
}

// 馬の詳細パネル。閉じずに候補馬を切り替えて比較できる。
let dialog, opener, lock;
function unlock() {
  if (!lock) return;
  const saved = lock;
  lock = null;
  Object.assign(document.body.style, saved.styles);
  window.scrollTo({top: saved.y, behavior: 'instant'});
  if (opener?.isConnected) opener.focus({preventScroll: true});
  opener = null;
}
export function closeManagedHorse() { if (dialog?.open) dialog.close(); unlock(); }
function showHorse(article, number, announce) {
  const race = raceOf(article.body), h = article.body.horses.find(x => x.number === number);
  if (!h) return;
  dialog.querySelector('#mg-horse-title').textContent = h.name;
  for (const b of dialog.querySelectorAll('[data-switch-horse]')) b.setAttribute('aria-pressed', String(Number(b.dataset.switchHorse) === number));
  const frame = frameFor(race, number);
  dialog.querySelector('.horse-detail-body').innerHTML = `<div class="horse-detail-role"><span>今回の役割</span><strong>${esc(h.role || '候補')}</strong></div><section><h3>理由</h3><p>${esc(h.reason)}</p></section><section class="horse-detail-risk"><h3>懸念点</h3><p>${esc(h.concern)}</p></section><p class="horse-detail-note">${number}番・${frame ? `${frame}枠（${frameColours[frame]}）` : '枠未確定'}。この記事の見立てを要約しています。</p>`;
  dialog.querySelector('.horse-detail-body').scrollTop = 0;
  dialog.querySelector('[role="status"]').textContent = announce ? `${number}番 ${h.name}の理由と懸念点を表示しました。` : '';
}
function openHorse(button, article, number) {
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.className = 'horse-detail-dialog';
    dialog.setAttribute('aria-labelledby', 'mg-horse-title');
    document.body.append(dialog);
    dialog.addEventListener('close', unlock);
    dialog.addEventListener('click', e => {
      const choice = e.target.closest('[data-switch-horse]');
      if (choice) { showHorse(dialog.article, Number(choice.dataset.switchHorse), true); backend.track('horse_switch', dialog.article.id || null); }
      else if (e.target.closest('[data-close-horse]') || e.target === dialog) closeManagedHorse();
    });
  }
  const race = raceOf(article.body), t = typeOf(article.public);
  dialog.article = article;
  dialog.dataset.persona = t.persona;
  dialog.innerHTML = `<header class="horse-detail-header"><div><p>記事内の馬メモ</p><h2 id="mg-horse-title"></h2></div><button type="button" class="horse-detail-close" data-close-horse aria-label="馬の詳細を閉じる">×</button></header><div class="horse-switcher"><p id="horse-detail-context">${esc(raceLabel(article.public))} · ${t.name}</p><div class="horse-switch-caption"><span>馬番・馬名で切り替え</span><small>✓ 表示中</small></div><div class="horse-switch-list" role="group" aria-label="比較する馬">${article.body.horses.filter(h => Number.isInteger(h.number)).map(h => `<button type="button" class="horse-switch-choice" data-switch-horse="${h.number}" aria-pressed="false" aria-label="${h.number}番 ${esc(h.name)}に切り替える"><b class="frame-badge frame-${frameFor(race, h.number) || 'unknown'}" aria-hidden="true">${h.number}</b><span class="horse-switch-name">${esc(h.name)}</span><span class="horse-switch-check" aria-hidden="true">✓</span></button>`).join('')}</div></div><div class="horse-detail-body"></div><span class="horse-switch-sr" role="status" aria-live="polite"></span><footer><button type="button" data-close-horse>閉じて記事の続きを読む</button></footer>`;
  showHorse(article, number, false);
  opener = button;
  lock = {y: window.scrollY, styles: Object.fromEntries(['position', 'top', 'width', 'overflow'].map(k => [k, document.body.style[k]]))};
  Object.assign(document.body.style, {position: 'fixed', top: `-${lock.y}px`, width: '100%', overflow: 'hidden'});
  dialog.showModal();
  backend.track('horse_detail_open', article.id || null);
}
export function mountArticle(root, article) {
  const node = root.querySelector('.mg-article');
  if (!node || !article.body || article.locked) return;
  const known = new Set((article.body.horses || []).map(h => h.number));
  for (const el of node.querySelectorAll('.horse-ref[data-horse],.horse-id[data-horse]')) {
    const number = Number(el.dataset.horse);
    if (!known.has(number) || el.closest('button,a')) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = el.className + ' horse-detail-trigger';
    button.innerHTML = el.innerHTML;
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-label', `${number}番 ${article.body.horses.find(h => h.number === number)?.name || ''}の理由と懸念点を開く`);
    button.addEventListener('click', () => openHorse(button, article, number));
    el.replaceWith(button);
  }
}

// ---- 公開ページ ----
const loading = '<div class="status-card" role="status"><b>読み込んでいます…</b></div>';
const failed = (message, c) => `<div class="error" role="alert"><b>表示できませんでした</b><p>${esc(message)}</p></div>${c.btn('もう一度読み込む', c.current(), 'secondary')}`;

export function articlePage() { return `<div class="mg-page" id="mg-root">${loading}</div>`; }
export async function mountArticlePage(root, id, c) {
  const box = root.querySelector('#mg-root');
  if (!box) return;
  let article;
  try { article = await backend.rpc('get_article', {p_id: id}); }
  catch (error) { if (box.isConnected) box.innerHTML = `<div class="content inner-page">${failed(error.message, c)}</div>`; return; }
  if (!box.isConnected) return;
  if (!article) {
    box.innerHTML = `<div class="content inner-page"><div class="status-card"><b>この記事は現在公開されていません</b><p>公開前、または公開を終了した記事です。</p></div>${c.btn('今週の予想へ', 'home', 'secondary')}</div>`;
    return;
  }
  box.innerHTML = `${c.routeBack('articles', '公開中の記事一覧に戻る')}${renderArticle(article, c)}`;
  mountArticle(box, article);
  backend.track(article.locked ? 'locked_article_open' : 'article_open', article.id, {access: article.public.access, revision: article.revision_no});
  box.addEventListener('click', async event => {
    const button = event.target.closest('[data-mg-revision]');
    if (!button) return;
    const view = box.querySelector('#mg-revision-view');
    view.innerHTML = loading;
    try {
      const old = await backend.rpc('get_article_revision', {p_id: article.id, p_no: Number(button.dataset.mgRevision)});
      if (!old) throw new Error('この版は表示できません。');
      const race = raceOf(old.body);
      view.innerHTML = `<div class="soft-box"><b>第${old.no}版（${timeLabel(old.at)} 公開）の内容</b>${old.body ? `<p>結論：${prose(race, old.body.conclusion)}</p><p>買い目：${(old.body.bets || []).map(bet => bet.join('－')).join('、')}（${esc(old.public.ticket_type)}・1点 ${yen(old.public.unit_amount)}）</p><p>懸念：${prose(race, old.body.concern)}</p>` : '<p>この版の本文は、閲覧権限のある方だけが確認できます。</p>'}</div>`;
      view.focus({preventScroll: false});
    } catch (error) { view.innerHTML = `<p class="ac-form-error" role="alert">${esc(error.message)}</p>`; }
  });
}

// 「予想」ページのまとめ。サーバーが返した一覧を、読む人の目的ごとに分けて並べる（権限の判定はサーバーの readable をそのまま使う）。
// 分け方：購入済み（読める有料）→ レース後（結果あり・発走後）→ 無料 → 販売中 → それ以外（販売終了）はレース後と同じ欄へ。
const at = (value, fallback = NaN) => { if (!value) return fallback; const t = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(value) ? value : value + (value.length === 16 ? ':00' : '') + '+09:00').getTime(); return Number.isNaN(t) ? fallback : t; };
export function groupArticles(items, now = new Date()) {
  const t = now.getTime(), g = {owned: [], free: [], onsale: [], ended: []};
  for (const x of items) {
    const p = x.public || {}, paid = p.access === 'paid';
    const over = !!x.result || at(p.race_date && p.post_time ? `${p.race_date}T${p.post_time}` : '') <= t;
    if (paid && x.readable) g.owned.push(x);
    else if (over) g.ended.push(x);
    else if (!paid) g.free.push(x);
    else if (at(p.sales_close_at) > t) g.onsale.push(x);
    else g.ended.push(x);
  }
  return g;
}
const groupInfo = [['free', '無料で読める', 'これからのレース。登録なしで読めます。'], ['onsale', '販売中', 'これからのレースの有料予想です。'], ['owned', '購入済み', 'ログイン中のアカウントで読める有料予想です。'], ['ended', 'レース後', '発走後・販売終了の予想です。結果が出たものは結果も載せています。']];
// upcoming = list_upcoming の結果（公開予約した記事の、日付・レース名・区分・公開予定の時刻だけ）。記事へのリンクは出さない。
function upcomingRow(u) {
  const t = typeOf(u), paid = u.access === 'paid';
  return `<li class="mg-soon-row" data-persona="${t.persona}"><i class="mg-soon-dot" aria-hidden="true"></i><span class="mg-soon-main"><b>${esc(raceLabel(u))}</b><small>${dateLabel(u.race_date)}</small><small>${esc(t.name)}</small></span><span class="mg-soon-side"><span class="badge ${paid ? '' : 'free'}">${paid ? (u.tier === 'premium' ? '有料・上位版' : '有料') : '無料'}</span><small>${timeLabel(u.visible_from)} 公開予定</small></span></li>`;
}
export function summaryHtml(items, now = new Date(), upcoming = []) {
  const g = groupArticles(items, now);
  const tile = (k, label, n) => `<button type="button" class="mg-sum-tile" ${n ? `data-jump="mg-sum-${k}"` : 'disabled'}><b>${n}<small>本</small></b><span>${label}</span></button>`;
  const tiles = groupInfo.map(([k, label]) => tile(k, k === 'free' ? '無料' : label, g[k].length)).join('') + (upcoming.length ? tile('soon', '公開予定', upcoming.length) : '');
  const section = (k, label, lead, n, body) => `<section class="mg-sum-group" id="mg-sum-${k}" tabindex="-1"><h2 class="mg-sum-heading">${label}<small>${n}本</small></h2><p class="mg-sum-lead">${lead}</p>${body}</section>`;
  const soon = upcoming.length ? section('soon', '公開予定', '公開の時刻になると、ここから読めるようになります。予定は変わることがあります。', upcoming.length, `<ul class="mg-soon">${upcoming.map(upcomingRow).join('')}</ul>`) : '';
  const [first, ...rest] = groupInfo.filter(([k]) => g[k].length).map(([k, label, lead]) => [k, section(k, label, lead, g[k].length, `<div class="race-list">${g[k].map(articleCard).join('')}</div>`)]);
  // 並び：無料・販売中・購入済み →（公開予定）→ レース後。
  const body = [first, ...rest].filter(Boolean), i = body.findIndex(([k]) => k === 'ended');
  const html = body.map(([, h]) => h);
  html.splice(i < 0 ? html.length : i, 0, soon);
  return `<div class="mg-sum${upcoming.length ? ' mg-sum-5' : ''}" role="group" aria-label="公開中の予想のまとめ">${tiles}</div>${html.join('')}`;
}

export function listPage(c) {
  return `<div class="content inner-page">${c.innerHero(c.real ? '無料予想は登録なしで読めます' : '記事管理から公開した記事', c.real ? '公開中の予想' : '公開中の記事', c.real ? '気になるレースから、お選びください。' : '無料予想は、登録しなくても読めます。')}<div id="mg-list">${loading}</div></div>`;
}
export async function mountList(root, c) {
  const box = root.querySelector('#mg-list');
  if (!box) return;
  try {
    // 公開予定は補助の情報。取れなくても、公開中の一覧はそのまま表示する。
    const [all, soon] = await Promise.all([backend.rpc('list_articles'), backend.rpc('list_upcoming').catch(() => [])]);
    const items = all.filter(x => x.public.market === c.market()), upcoming = (Array.isArray(soon) ? soon : []).filter(x => x.market === c.market());
    if (!box.isConnected) return;
    const note = `<p class="small">${backend.paymentUrl ? '価格は設定案です。お支払いは決済代行会社のページで行います。' : c.real && !c.localPreview ? '価格は設定案です。決済は未接続で、課金はありません。' : '検証環境の記事です。レース・予想は仮データ、価格は設定案です。'}</p>`;
    box.innerHTML = items.length || upcoming.length ? summaryHtml(items, new Date(), upcoming) + note
      : `<div class="empty"><b>公開中の記事はまだありません</b><p>${c.market() === 'local' ? '地方競馬' : '中央競馬'}の記事を公開すると、ここに表示されます。</p></div>`;
  } catch (error) { if (box.isConnected) box.innerHTML = failed(error.message, c); }
}

// ホームに、公開中の記事への入口を差し込む（接続時のみ）。既存の「まず読む無料1本」と3タイプの並びは変えない。
export async function mountHomeShelf(root, c) {
  const anchor = root.querySelector('.catalog-section, .local-summary');
  if (!anchor) return;
  let items;
  try { items = (await backend.rpc('list_articles')).filter(x => x.public.market === c.market()); } catch { return; }
  if (!anchor.isConnected || !items.length) return;
  const section = document.createElement('section');
  section.className = 'catalog-section mg-shelf';
  section.innerHTML = `<h2 class="sales-heading"><span>記事管理から</span>公開中の記事</h2><p class="section-intro">管理画面で公開した記事を、そのまま読めます</p><div class="race-list">${items.slice(0, 3).map(articleCard).join('')}</div>${items.length > 3 ? c.btn('公開中の記事をすべて見る', 'articles', 'secondary') : ''}`;
  anchor.before(section);
}
