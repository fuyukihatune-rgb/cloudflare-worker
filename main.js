/*
 * Fuyuki Ishikawa's Portfolio Site Main JavaScript
 *
 * このファイルはサイトのインタラクティブな機能を担当します。
 * - note記事のRSSフィード取得と表示
 * - 記事のページネーション
 * - サイト内リーダー（モーダル）の制御
 * - その他UIイベントのハンドリング
 *
 * DOMの準備が完了してからスクリプトが実行されるように、
 * 全体を DOMContentLoaded イベントリスナーで囲んでいます。
 */
document.addEventListener('DOMContentLoaded', () => {

  /**
   * ========================================================================
   * 1. note記事取得と表示ロジック
   * ========================================================================
   *
   * note.comからRSSフィードを取得し、ページネーション付きで表示します。
   * 公開プロキシを利用し、CORSエラーを回避します。
   */
  function setupNoteSection() {
    // --- DOM要素の取得 ---
    const list = document.getElementById('noteList');
    const pagination = document.getElementById('notePagination');
    const prevBtn = document.getElementById('prevPage');
    const nextBtn = document.getElementById('nextPage');
    const pageInfo = document.getElementById('pageInfo');

    // --- 定数定義 ---
    const noteUsername = document.body.dataset.noteUsername || 'ncc1030';
    const rssUrl = `https://note.com/${noteUsername}/rss`;
    // CORSエラーを回避するための公開プロキシサーバーのリスト
    const proxies = [
      'https://api.allorigins.win/raw?url=',
      'https://api.codetabs.cn/v1/proxy?quest=',
      'https://thingproxy.freeboard.io/fetch/'
    ];
    
    // --- 状態管理変数 ---
    let allArticles = []; // 全記事を保持する配列
    let currentPage = 1;  // 現在のページ番号
    const articlesPerPage = 6; // 1ページあたりの記事数

    // --- 関数定義 ---

    /**
     * エラーメッセージを表示する関数
     * @param {string} msg - 表示するメッセージ
     * @param {Error} [err] - コンソールに出力するエラーオブジェクト
     */
    function showError(msg, err) {
      list.textContent = 'note の取得に失敗しました。' + (msg || '') + '（CORSによるブロックなどが原因の可能性があります）';
      if (err) console.error('note fetch error:', err);
    }

    /**
     * 日付を「X時間前」のような相対的な形式に変換する関数
     * @param {Date} date - 変換するDateオブジェクト
     * @returns {string} - 相対的な時間文字列
     */
    function timeAgo(date) {
      const now = new Date();
      const seconds = Math.floor((now - date) / 1000);

      let interval = seconds / 31536000; // 年
      if (interval > 1) {
        return Math.floor(interval) + "年前";
      }
      interval = seconds / 2592000; // 月
      if (interval > 1) {
        return Math.floor(interval) + "ヶ月前";
      }
      interval = seconds / 86400; // 日
      if (interval > 1) {
        return Math.floor(interval) + "日前";
      }
      interval = seconds / 3600; // 時間
      if (interval > 1) {
        return Math.floor(interval) + "時間前";
      }
      interval = seconds / 60; // 分
      if (interval > 1) {
        return Math.floor(interval) + "分前";
      }
      return "たった今";
    }

    /**
     * 複数のプロキシを順番に試してRSSフィードを取得する関数
     * @param {number} [idx=0] - 使用するプロキシのインデックス
     */
    function tryFetch(idx = 0) {
      const target = idx < proxies.length ? proxies[idx] + encodeURIComponent(rssUrl) : rssUrl;
      fetchWithTimeout(target, { timeout: 8000 })
        .then(res => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.text(); })
        .then(text => { try { parseAndRender(text); } catch (e) {
          if (idx + 1 < proxies.length) tryFetch(idx + 1);
          else showError('取得は成功しましたが、記事の解析に失敗しました。', e);
        }})
        .catch(err => {
          if (idx + 1 < proxies.length) tryFetch(idx + 1);
          else showError('すべてのプロキシで取得に失敗しました。', err);
        })
    }

    /**
     * 取得したXMLテキストを解析し、記事データを描画する関数
     * @param {string} xmlText - RSSフィードのXMLテキスト
     */
    function parseAndRender(xmlText) {
      const parser = new DOMParser();
      const doc = parser.parseFromString(xmlText, 'application/xml');
      if (doc.querySelector('parsererror')) throw new Error('XML 解析に失敗しました');

      // 日付の降順で記事をソートし、最新20件を取得
      const raw = Array.from(doc.querySelectorAll('item')).map(node => {
        const pub = node.querySelector('pubDate')?.textContent || '';
        const ts  = Date.parse(pub) || 0;
        return { node, ts };
      }).sort((a, b) => b.ts - a.ts).slice(0, 20).map(x => x.node);

      if (!raw.length) { showError('（取得は成功したが記事が見つかりません）'); return; }

      allArticles = raw;
      currentPage = 1;
      renderPage();
    }

    /**
     * 指定されたページのnote記事カードを描画する関数
     */
    function renderPage() {
      const startIndex = (currentPage - 1) * articlesPerPage;
      const endIndex = startIndex + articlesPerPage;
      const displayItems = allArticles.slice(startIndex, endIndex);
      const totalPages = Math.ceil(allArticles.length / articlesPerPage);

      list.innerHTML = ''; // 既存のリストをクリア
      displayItems.forEach(item => {
        // --- 記事データの抽出 ---
        const title = item.querySelector('title')?.textContent || '（無題）';
        const link  = item.querySelector('link')?.textContent || `https://note.com/${noteUsername}`;
        const pubDateStr = item.querySelector('pubDate')?.textContent;
        const desc  = item.querySelector('description')?.textContent || item.querySelector('content\\:encoded')?.textContent || '';
        const strip = s => (s||'').replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();
        const excerpt = strip(desc).slice(0,80);

        // --- カード要素の生成 ---
        const pubDate = pubDateStr ? new Date(pubDateStr) : null;
        const fullDate = pubDate ? pubDate.toLocaleString('ja-JP', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
        const relativeTime = pubDate ? timeAgo(pubDate) : '';

        const card = document.createElement('div');
        card.className = 'note-item';
        card.innerHTML = `
          <div class="note-item-content">
            <h4 class="note-item-title">
              ${title}
            </h4>
            <p class="note-item-excerpt">${excerpt}...</p>
            <div class="note-item-meta" title="${fullDate}">${relativeTime}</div>
          </div>
          <button class="read-btn">サイト内で読む</button>
        `;
        
        // 48時間以内に投稿された記事に「NEW」バッジを追加
        if (pubDate && (new Date() - pubDate) < 48 * 60 * 60 * 1000) {
          const titleEl = card.querySelector('.note-item-title');
          const badge = document.createElement('span');
          badge.className = 'new-badge';
          badge.textContent = 'NEW';
          titleEl.appendChild(badge);
        }

        // --- イベントリスナーの設定 ---
        card.querySelector('.read-btn').addEventListener('click', (e) => {
          e.stopPropagation(); // 親要素へのイベント伝播を停止
          openReader({ title, pub: pubDateStr, html: desc, link });
        });
        list.appendChild(card);
      });

      // --- ページネーションの表示制御 ---
      if (totalPages > 1) {
        pagination.style.display = 'flex';
        pageInfo.textContent = `${currentPage} / ${totalPages}`;
        prevBtn.disabled = currentPage === 1;
        nextBtn.disabled = currentPage === totalPages;
      } else {
        pagination.style.display = 'none';
      }

      const readAll = document.getElementById('readAll');
      if (readAll) readAll.href = `https://note.com/${noteUsername}`;
    }

    /**
     * タイムアウト機能付きのfetch関数
     * @param {string} resource - リクエストURL
     * @param {object} [options={}] - fetchのオプション
     * @returns {Promise<Response>}
     */
    function fetchWithTimeout(resource, options = {}) {
      const { timeout = 8000 } = options;
      return Promise.race([
        fetch(resource, { cache: 'no-store' }), // 常に最新のデータを取得
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), timeout))
      ]);
    }

    /**
     * 最終更新日時を表示する関数
     */
    function stampUpdated() {
      const el = document.getElementById('noteUpdated');
      if (!el) return;
      const d = new Date();
      el.textContent = `最終更新: ${d.toLocaleString('ja-JP', { month:'long', day:'numeric', hour:'2-digit', minute:'2-digit' })}`;
    }

    // --- 初期化処理 ---
    const origParse = parseAndRender;
    parseAndRender = function(xmlText){ // 関数を拡張して更新時刻表示を追加
      origParse(xmlText);
      stampUpdated();
    }

    tryFetch(0); // 初回の記事取得を実行

    // --- イベントリスナーの設定 ---
    document.getElementById('refreshNotes')?.addEventListener('click', () => {
      list.textContent = '更新中…';
      tryFetch(0);
    });

    prevBtn?.addEventListener('click', () => {
      if (currentPage > 1) { currentPage--; renderPage(); }
    });

    nextBtn?.addEventListener('click', () => {
      const totalPages = Math.ceil(allArticles.length / articlesPerPage);
      if (currentPage < totalPages) { currentPage++; renderPage(); }
    });
  }


  /**
   * ========================================================================
   * 2. サイト内リーダー（モーダル）ロジック
   * ========================================================================
   */
  // --- 定数定義 ---
  // 全文取得APIのエンドポイント。相対パスで指定することで、どのドメインでも動作する。
  const FULLTEXT_ENDPOINT = '/api';

  /**
   * HTML文字列をサニタイズ（無害化）する関数
   * @param {string} dirty - サニタイズ前のHTML文字列
   * @returns {string} サニタイズ後のHTML文字列
   */
  function sanitizeHtml(dirty){
    try{
      const tmp = document.createElement('div');
      tmp.innerHTML = dirty;
      // 危険なタグや不要なタグを除去
      tmp.querySelectorAll('script,iframe,object,embed,link,style').forEach(n=>n.remove());
      // 外部リンクは新規タブで開くように設定
      tmp.querySelectorAll('a[href]').forEach(a=>{ a.target = '_blank'; a.rel = 'noopener'; });
      return tmp.innerHTML;
    }catch{ return ''; }
  }

  /**
   * サイト内リーダーを開く非同期関数
   * @param {object} article - 記事データ { title, pub, html, link }
   */
  async function openReader({ title, pub, html, link }){
    // --- DOM要素の取得 ---
    const overlay = document.getElementById('readerOverlay');
    const titleEl = document.getElementById('readerTitle');
    const metaEl  = document.getElementById('readerMeta');
    const bodyEl  = document.getElementById('readerBody');
    const openOriginal = document.getElementById('readerOpenOriginal');

    // --- モーダルの内容を初期化 ---
    titleEl.textContent = title;
    metaEl.textContent = pub ? new Date(pub).toLocaleString('ja-JP', { year:'numeric', month:'long', day:'numeric', hour:'2-digit', minute:'2-digit' }) : '';
    bodyEl.innerHTML = '読込中…';

    // --- 全文取得APIを呼び出す ---
    if (FULLTEXT_ENDPOINT) {
      try{
        const controller = new AbortController();
        const timer = setTimeout(()=>controller.abort(), 9000); // 9秒でタイムアウト
        const res = await fetch(`${FULLTEXT_ENDPOINT}/fulltext?url=${encodeURIComponent(link)}`, { signal: controller.signal });
        clearTimeout(timer);

        if (res.ok) {
          const data = await res.json();
          bodyEl.innerHTML = data?.html ? sanitizeHtml(data.html) : sanitizeHtml(html || '本文を取得できませんでした');
        } else {
          // APIが失敗した場合はRSSの抜粋にフォールバック
          bodyEl.innerHTML = sanitizeHtml(html || '本文を取得できませんでした');
        }
      }catch{
        // APIへのfetch自体が失敗した場合（タイムアウトなど）も、
        // RSSの抜粋にフォールバックして表示を継続する
        bodyEl.innerHTML = sanitizeHtml(html || '本文を取得できませんでした');
      }
    } else {
      // APIエンドポイントが未設定の場合はRSSの抜粋を表示
      bodyEl.innerHTML = sanitizeHtml(html || '本文を取得できませんでした');
    }

    // --- モーダルを表示 ---
    openOriginal.href = link;
    overlay.style.display = 'flex';
    overlay.setAttribute('aria-hidden','false');
    document.body.style.overflow = 'hidden'; // 背景のスクロールを禁止
  }

  /**
   * サイト内リーダーを閉じる関数
   */
  function closeReader(){
    const overlay = document.getElementById('readerOverlay');
    overlay.style.display = 'none';
    overlay.setAttribute('aria-hidden','true');
    document.body.style.overflow = ''; // 背景のスクロールを許可
  }

  // --- イベントリスナーの設定 ---
  document.getElementById('readerClose')?.addEventListener('click', closeReader);
  document.getElementById('readerOverlay')?.addEventListener('click', (e)=>{
    // オーバーレイの背景部分をクリックした場合のみ閉じる
    if (e.target.id === 'readerOverlay') closeReader();
  });


  /**
   * ========================================================================
   * 3. その他のUIイベント
   * ========================================================================
   */
  // --- ヘッダー：スクロールに応じた表示/非表示制御 ---
  (function() {
    const header = document.querySelector('.appbar');
    if (!header) return;

    let lastScrollY = window.scrollY;
    const headerHeight = header.offsetHeight;

    window.addEventListener('scroll', () => {
      const currentScrollY = window.scrollY;

      if (currentScrollY > lastScrollY && currentScrollY > headerHeight) {
        // 下にスクロールした場合、ヘッダーを隠す
        header.classList.add('appbar--hidden');
      } else {
        // 上にスクロールした場合、ヘッダーを表示する
        header.classList.remove('appbar--hidden');
      }

      lastScrollY = currentScrollY;
    });
  })();


  /**
   * ========================================================================
   * 4. 雪のエフェクト
   * ========================================================================
   */
  function setupSnowEffect() {
    const startBtn = document.getElementById('startSnowBtn');
    const stopBtn = document.getElementById('stopSnowBtn');
    if (!startBtn || !stopBtn) return;

    let snowTimer;
    let activeFlakes = [];

    function makeFlake() {
      const flake = document.createElement('div');
      flake.className = 'flake';
      flake.textContent = '❄️';

      const duration = 8 + Math.random() * 10;
      flake.style.left = `${Math.random() * 100}vw`;
      flake.style.fontSize = `${12 + Math.random() * 20}px`;
      flake.style.opacity = String(0.7 + Math.random() * 0.3);
      
      if (Math.random() > 0.5) {
        flake.classList.add('sway');
        flake.style.animationDuration = `${duration}s, ${2 + Math.random() * 4}s`; // fall, sway
      } else {
        flake.style.animationDuration = `${duration}s`; // fall only
      }
      
      document.body.appendChild(flake);
      activeFlakes.push(flake);

      // アニメーション終了後にDOMから要素を削除
      setTimeout(() => {
        flake.remove();
        activeFlakes = activeFlakes.filter(f => f !== flake);
      }, duration * 1000);
    }

    function startSnow() {
      for (let i = 0; i < 10; i++) makeFlake(); // 初期バースト
      snowTimer = setInterval(makeFlake, 400);
      startBtn.style.display = 'none';
      stopBtn.style.display = 'flex';
    }

    function stopSnow() {
      clearInterval(snowTimer);
      activeFlakes.forEach(flake => flake.remove()); // 残っている雪をすべて削除
      activeFlakes = [];
      stopBtn.style.display = 'none';
      startBtn.style.display = 'flex';
    }

    startBtn.addEventListener('click', startSnow);
    stopBtn.addEventListener('click', stopSnow);
  }

  /**
   * ========================================================================
   * 初期化処理の呼び出し
   * ========================================================================
   */
  setupNoteSection();
  setupSnowEffect();
});