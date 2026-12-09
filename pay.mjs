// お支払いページ（有料記事1本）。2026-12-09 のユーザー指示による。
// ・支払いは、外部の決済代行会社のページ（クレジットカード／銀行振込）で行う。このサイトでは支払情報を受け取らない。
// ・代行会社のページのURLは接続設定（backend-config.mjs の payment.url）に入れる。空のあいだは「準備中」と表示し、支払えるように見せない。
// ・閲覧権限は、支払いの確認が取れたあとにサーバー側で付与する。決済ページから戻ってきただけでは読めるようにしない。
import * as backend from './backend.mjs';
import {esc, raceLabel, dateLabel, timeLabel, isPremium} from './managed.mjs';
import {legalLinks} from './legal.mjs';

const loading = '<div class="status-card" role="status"><b>読み込んでいます…</b></div>';
const yen = n => Number(n || 0).toLocaleString('ja-JP');

export function payShell() { return `<div class="content inner-page pay-page" id="pay-root">${loading}</div>`; }

// a：get_article の結果。o = {url, email}
export function renderPay(a, c, o = {}) {
  const head = c.routeBack(a ? `article/${a.id}` : 'articles', a ? '記事の案内に戻る' : '公開中の予想に戻る') + c.innerHero('ウマヨミ', 'お支払い', '情報料のお支払い方法をご確認ください。');
  const stop = (title, text, label, path) => `${head}<div class="status-card"><b>${title}</b><p>${text}</p></div>${c.btn(label, path, 'secondary')}`;
  if (!a) return stop('この記事は現在公開されていません', '公開前、または公開を終了した記事です。', '公開中の予想へ', 'articles');
  const p = a.public;
  if (p.access !== 'paid') return stop('この記事は無料で読めます', 'お支払いは必要ありません。', '記事を読む', `article/${a.id}`);
  if (!a.locked) return stop('この記事はすでに読めます', '閲覧できる状態です。重ねてお支払いいただく必要はありません。', '記事を読む', `article/${a.id}`);
  if (isPremium(p)) return stop('上位版は準備中です', '値段が決まっていないため、まだお支払いいただけません。課金は発生しません。', '記事の案内に戻る', `article/${a.id}`);
  if (a.sales_open === false) return stop('販売は終了しました', '購入済みの方は、ログインすると全文を読めます。', '記事の案内に戻る', `article/${a.id}`);
  const ready = !!o.url;
  return `${head}
    <section class="pay-box"><h2>ご注文の内容</h2>
      <dl class="pay-rows"><div><dt>対象</dt><dd>${esc(raceLabel(p))}<small>${dateLabel(p.race_date)}${p.post_time ? ` ${esc(p.post_time)} 発走` : ''}</small></dd></div>
      <div><dt>内容</dt><dd>有料記事 1本<small>単発購入・自動更新なし</small></dd></div>
      <div><dt>販売締切</dt><dd>${timeLabel(p.sales_close_at) || '—'}</dd></div></dl>
      <p class="pay-total"><span>情報料（税込）</span><strong>${yen(a.price?.amount_jpy)}<small>円</small></strong></p>
      <p class="pay-note">${esc(a.price?.note || '設定案')}。馬券代は別です。</p></section>
    <section class="pay-box"><h2>お支払い方法</h2>
      <ul class="pay-methods"><li><b>クレジットカード</b><span>お支払いの確認が取れしだい、全文を読めるようになります。</span></li>
      <li><b>銀行振込</b><span>入金の確認後に、全文を読めるようになります。確認までお時間をいただく場合があります。</span></li></ul>
      <p class="pay-note">どちらも、決済代行会社のページでお手続きいただきます。</p></section>
    <section class="pay-box"><h2>お手続きの流れ</h2>
      <ol class="pay-steps"><li>下のボタンから、決済代行会社のページを開きます。</li><li>クレジットカードか銀行振込を選んで、お支払いください。</li><li>お支払いの確認後、このサイトにログインすると全文を読めます。</li></ol></section>
    <ul class="pay-cautions"><li>決済ページから戻っただけでは、読めるようにはなりません。お支払いの確認後に読めるようになります。</li>
      <li>カード番号などの支払情報は、このサイトでは受け取らず、保存もしません。</li>
      ${o.email ? `<li>確認のため、決済ページでは会員登録と同じメールアドレス（${esc(o.email)}）をご入力ください。</li>` : ''}
      <li>的中や利益を保証するものではありません。20歳以上の方向けです。</li></ul>
    ${ready ? `<a class="pay-go" href="${esc(o.url)}" target="_blank" rel="noopener noreferrer" data-pay-open>決済ページへ進む${c.icon('arrow')}</a><p class="pay-note pay-center">決済代行会社のページが、新しいタブで開きます。</p>`
      : `<div class="pay-wait" role="note"><b>決済ページは準備中です</b><p>まだお支払いいただけません。課金は発生しません。</p></div><button class="pay-go" type="button" disabled>決済ページへ進む（準備中）</button>`}
    <p class="pay-note pay-center">お支払いの前に、販売条件と規約をご確認ください。</p>${legalLinks()}
    ${c.btn('記事の案内に戻る', `article/${a.id}`, 'secondary')}`;
}

export async function mountPay(root, id, c) {
  const box = root.querySelector('#pay-root');
  if (!box) return;
  let article;
  try { article = await backend.rpc('get_article', {p_id: id}); }
  catch (error) { if (box.isConnected) box.innerHTML = `<div class="error" role="alert"><b>表示できませんでした</b><p>${esc(error.message)}</p></div>${c.btn('もう一度読み込む', c.current(), 'secondary')}`; return; }
  if (!box.isConnected) return;
  box.innerHTML = renderPay(article, c, {url: backend.paymentUrl, email: backend.email()});
  if (article) backend.track('pay_page_open', article.id, {ready: !!backend.paymentUrl});
  box.querySelector('[data-pay-open]')?.addEventListener('click', () => backend.track('pay_link_open', article.id));
}
