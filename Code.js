/**
 * ============================================================
 * YouTube AI Video Digest → Google Doc  → Notebook LM (v6 — HTML + iOS Client)
 * ============================================================
 */

// ── CONFIG ────────────────────────────────────────────────────
const YOUTUBE_API_KEY      = "AIz****************"; // ← your Data API v3 key
const VIDEOS_PER_CHANNEL   = 5;
const TRANSCRIPT_MAX_CHARS = 4000;
const INCLUDE_TRANSCRIPT   = true;
const REUSE_DOC_ID         = ""; 

// ── CHANNEL DEFINITIONS ───────────────────────────────────────
const CHANNELS = [
  {
    name        : "Andrej Karpathy",
    handle      : "@AndrejKarpathy",
    id          : "UCMLz-nEJBq_J9t-MiN9RJjw",
    description : "Deep dives into LLM architecture — the legendary \"Zero to Hero\" series.",
    emoji       : "🧠",
    searchQuery : "neural network transformer LLM",
  },
  {
    name        : "IBM Technology",
    handle      : "@IBMTechnology",
    id          : "UCKWaEZ-_VweaEx1j62do_vQ",
    description : "High-level explanations of enterprise AI, cloud, and infrastructure.",
    emoji       : "🏢",
    searchQuery : "artificial intelligence machine learning",
  },
  {
    name        : "Harvard CS50",
    handle      : "@cs50",
    id          : "UCcabW7890RKJzL968QWEykA",
    description : "Academic rigour from CS50's AI and data-science tracks.",
    emoji       : "🎓",
    searchQuery : "artificial intelligence data science",
  },
  {
    name        : "3Blue1Brown",
    handle      : "@3blue1brown",
    id          : "UCYO_jab_esuFRV4b17AJtAg",
    description : "Visual mathematics behind neural networks and transformers.",
    emoji       : "📐",
    searchQuery : "neural network deep learning",
  },
  {
    name        : "DeepLearning.AI",
    handle      : "@Deeplearningai",
    id          : "UCcIXc5mABiqYTPVF7D1Eefw",
    description : "Industry-standard AI updates and courses from Andrew Ng's team.",
    emoji       : "🤖",
    searchQuery : "deep learning artificial intelligence",
  },
  {
    name        : "Computerphile",
    handle      : "@Computerphile",
    id          : "UC9-y-6csu5WGm29I7JiwpnA",
    description : "Conceptual breakdowns of AI safety, logic, and computer science.",
    emoji       : "💻",
    searchQuery : "artificial intelligence machine learning",
  },
];

// ── MAIN ──────────────────────────────────────────────────────
function buildAIVideoDigest() {
  validateApiKey_();
  resolveChannelIds_();

  const doc  = getOrCreateDoc_();
  const body = doc.getBody();
  body.clear();
  writeDocHeader_(body);

  let grandTotal = 0, transcriptCount = 0;

  CHANNELS.forEach(channel => {
    Logger.log(`\n▶ ${channel.name}  (id: ${channel.id})`);
    const videos = fetchVideos_(channel);
    grandTotal += videos.length;

    if (INCLUDE_TRANSCRIPT) {
      videos.forEach((video, i) => {
        Logger.log(`  [${i+1}/${videos.length}] ${video.title}`);
        video.transcript = fetchTranscript_(video.id);
        if (video.transcript) transcriptCount++;
        Utilities.sleep(500); // Politeness delay
      });
    }

    writeChannelSection_(body, channel, videos);
  });

  writeDocFooter_(body, grandTotal, transcriptCount);
  const url = doc.getUrl();
  Logger.log(`\n✅ Done — ${transcriptCount}/${grandTotal} transcripts  •  ${url}`);
  return url;
}


// ── TRANSCRIPT: MULTI-STRATEGY FETCH ──────────────────────────

function fetchTranscript_(videoId) {
  let transcript = "";

  // Strategy 1: HTML Scrape (Gold Standard for Apps Script)
  transcript = tryHtmlScrape_(videoId);
  if (transcript) return transcript;

  // Strategy 2: iOS InnerTube (Fallback)
  transcript = tryIosClient_(videoId);
  if (transcript) return transcript;

  Logger.log(`    ✗ All transcript strategies failed.`);
  return "";
}

function tryHtmlScrape_(videoId) {
  try {
    const url = `https://www.youtube.com/watch?v=${videoId}`;
    const resp = UrlFetchApp.fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9"
      },
      muteHttpExceptions: true
    });

    if (resp.getResponseCode() !== 200) return "";

    const html = resp.getContentText();
    
    // Extract ytInitialPlayerResponse using string markers to avoid regex failures
    const marker = "ytInitialPlayerResponse = ";
    const start = html.indexOf(marker);
    if (start === -1) {
      Logger.log("    [HTML] No ytInitialPlayerResponse found.");
      return "";
    }
    
    let jsonString = html.substring(start + marker.length);
    const end = jsonString.indexOf("};");
    jsonString = jsonString.substring(0, end + 1);

    const json = JSON.parse(jsonString);
    return processCaptionTracks_(json, "HTML");
    
  } catch (e) {
    Logger.log(`    [HTML] Error: ${e.message}`);
    return "";
  }
}

function tryIosClient_(videoId) {
  try {
    const url = `https://www.youtube.com/youtubei/v1/player?key=AIzaSyB-63vPrdThhKuerbB2N_l7Kwwcxj6yUAc&prettyPrint=false`;
    const payload = {
      context: {
        client: {
          clientName: "IOS",
          clientVersion: "19.28.1",
          hl: "en", gl: "US",
          deviceMake: "Apple", deviceModel: "iPhone14,5",
          osName: "iOS", osVersion: "16.4"
        }
      },
      videoId: videoId
      // Note: intentionally omitting 'params: "CgIQBg=="' to prevent HTTP 400.
    };

    const resp = UrlFetchApp.fetch(url, {
      method: "post",
      contentType: "application/json",
      headers: { "User-Agent": "com.google.ios.youtube/19.28.1 (iPhone14,5; U; CPU iOS 16_4 like Mac OS X; en_US)" },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });

    if (resp.getResponseCode() !== 200) {
      Logger.log(`    [IOS] HTTP ${resp.getResponseCode()}`);
      return "";
    }

    const json = JSON.parse(resp.getContentText());
    return processCaptionTracks_(json, "IOS");
  } catch (e) {
    Logger.log(`    [IOS] Error: ${e.message}`);
    return "";
  }
}

function processCaptionTracks_(json, strategyName) {
  const status = json?.playabilityStatus?.status;
  if (status && status !== "OK") {
    Logger.log(`    [${strategyName}] Playability: ${status}`);
    return "";
  }

  const tracks = json?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
  if (!tracks || tracks.length === 0) {
    Logger.log(`    [${strategyName}] No captionTracks present.`);
    return "";
  }

  Logger.log(`    [${strategyName}] ✓ ${tracks.length} track(s): ` + tracks.map(t => `${t.languageCode}/${t.kind||"manual"}`).join(", "));

  // Pick best English track
  const track =
    tracks.find(t => t.languageCode === "en" && t.kind === "asr") ||
    tracks.find(t => t.languageCode === "en") ||
    tracks.find(t => t.languageCode?.startsWith("en")) ||
    tracks[0];

  if (!track?.baseUrl) return "";

  // Fetch caption content as json3
  const sep = track.baseUrl.includes("?") ? "&" : "?";
  const capResp = UrlFetchApp.fetch(`${track.baseUrl}${sep}fmt=json3`, {
    headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36" },
    muteHttpExceptions: true
  });

  if (capResp.getResponseCode() !== 200) return "";

  const capText = capResp.getContentText().trim();
  let transcript = "";

  if (capText.startsWith("{"))      transcript = parseJson3_(capText);
  else if (capText.startsWith("<")) transcript = parseXml_(capText);

  if (transcript) Logger.log(`    [${strategyName}] ✓ Parsed ${transcript.length} chars`);
  return transcript;
}


// ── CAPTION PARSERS ───────────────────────────────────────────

function parseJson3_(raw) {
  try {
    const data  = JSON.parse(raw);
    const words = [];
    (data.events || []).forEach(ev => {
      if (!ev.segs) return;
      const line = ev.segs.map(s => s.utf8 || "").join("").replace(/\n/g, " ").trim();
      if (line && line.trim() !== "") words.push(line);
    });
    return truncate_(words.join(" ").replace(/\s{2,}/g, " ").trim());
  } catch (e) { return ""; }
}

function parseXml_(xml) {
  const segs = [], re = /<text[^>]*>([\s\S]*?)<\/text>/g;
  let m;
  while ((m = re.exec(xml)) !== null) {
    const t = m[1]
      .replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">")
      .replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&apos;/g,"'")
      .replace(/&#\d+;/g," ").replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();
    if (t) segs.push(t);
  }
  return truncate_(segs.join(" "));
}

function truncate_(text) {
  if (!text) return "";
  text = text.trim();
  if (text.length <= TRANSCRIPT_MAX_CHARS) return text;
  const cut = text.lastIndexOf(" ", TRANSCRIPT_MAX_CHARS);
  return (cut > 0 ? text.substring(0, cut) : text.substring(0, TRANSCRIPT_MAX_CHARS)) + " […]";
}


// ── DEBUG ─────────────────────────────────────────────────────

function debugSingleVideo() {
  const videoId = "kCc8FmEb1nY"; // Karpathy — Let's build GPT
  Logger.log("=== DEBUG: " + videoId + " ===\n");

  Logger.log("--- Strategy 1: HTML Scrape ---");
  const htmlRes = tryHtmlScrape_(videoId);
  Logger.log(htmlRes ? "Success!\n" : "Failed.\n");

  Logger.log("--- Strategy 2: IOS Fallback ---");
  const iosRes = tryIosClient_(videoId);
  Logger.log(iosRes ? "Success!\n" : "Failed.\n");
}

function debugChannels() {
  validateApiKey_();
  CHANNELS.forEach(ch => {
    const r = fetchJson_(buildSearchUrl_(ch, 1));
    Logger.log(`${r?.items?.length > 0 ? "✓" : "✗"} ${ch.name} (${ch.id})`);
  });
}


// ── CHANNEL ID RESOLVER ───────────────────────────────────────

function resolveChannelIds_() {
  CHANNELS.forEach(ch => {
    const r = fetchJson_(buildSearchUrl_(ch, 1));
    if (r?.items?.length > 0) return;
    Logger.log(`  ⚠ Resolving ${ch.name} via ${ch.handle}…`);
    const h = fetchJson_(
      `https://www.googleapis.com/youtube/v3/channels?part=id`
      + `&forHandle=${encodeURIComponent(ch.handle)}&key=${YOUTUBE_API_KEY}`
    );
    if (h?.items?.length > 0) {
      Logger.log(`  ✓ ${ch.name}: ${ch.id} → ${h.items[0].id}`);
      ch.id = h.items[0].id;
    }
  });
}


// ── YOUTUBE DATA API ──────────────────────────────────────────

function fetchVideos_(channel) {
  const r = fetchJson_(buildSearchUrl_(channel, VIDEOS_PER_CHANNEL));
  if (!r?.items?.length) { Logger.log(`  ⚠ No videos found`); return []; }

  const ids = r.items.map(i => i.id?.videoId).filter(Boolean).join(",");
  const d   = fetchJson_(
    `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails`
    + `&id=${encodeURIComponent(ids)}&key=${YOUTUBE_API_KEY}`
  );
  return d?.items ? d.items.map(parseVideo_) : [];
}

function buildSearchUrl_(ch, max) {
  return `https://www.googleapis.com/youtube/v3/search?part=snippet`
    + `&channelId=${ch.id}&q=${encodeURIComponent(ch.searchQuery)}`
    + `&type=video&order=relevance&maxResults=${max||VIDEOS_PER_CHANNEL}`
    + `&key=${YOUTUBE_API_KEY}`;
}

function parseVideo_(item) {
  const s=item.snippet||{}, st=item.statistics||{}, cd=item.contentDetails||{};
  return {
    id:item.id, title:s.title||"Untitled", description:s.description||"",
    publishedAt:s.publishedAt||"", url:`https://www.youtube.com/watch?v=${item.id}`,
    views:formatNumber_(st.viewCount), likes:formatNumber_(st.likeCount),
    comments:formatNumber_(st.commentCount), duration:parseDuration_(cd.duration),
    transcript:"",
  };
}


// ── DOC WRITING ───────────────────────────────────────────────

function writeDocHeader_(body) {
  body.appendParagraph("🎬 AI Video Digest + Transcripts")
      .setHeading(DocumentApp.ParagraphHeading.TITLE)
      .setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  body.appendParagraph(
    `${CHANNELS.length} creators  •  ${VIDEOS_PER_CHANNEL} videos each  •  ${formatDate_(new Date())}`
  ).setHeading(DocumentApp.ParagraphHeading.SUBTITLE)
   .setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  body.appendHorizontalRule();
  body.appendParagraph("📋 Creators in this digest:").setBold(true).setFontSize(12);
  CHANNELS.forEach(ch =>
    body.appendParagraph(`  ${ch.emoji}  ${ch.name}  —  ${ch.description}`)
        .setFontSize(11).setIndentStart(20)
  );
  body.appendParagraph("");
  body.appendHorizontalRule();
}

function writeChannelSection_(body, channel, videos) {
  body.appendParagraph(`${channel.emoji}  ${channel.name}`)
      .setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph(channel.description).setItalic(true).setFontSize(11);
  const cu = `https://www.youtube.com/channel/${channel.id}`;
  const lp = body.appendParagraph(`🔗 ${cu}`);
  lp.setFontSize(10).setForegroundColor("#1a73e8");
  lp.editAsText().setLinkUrl(cu);
  body.appendParagraph("");
  if (!videos.length) {
    body.appendParagraph("  ⚠️  No videos found.").setItalic(true);
  } else {
    videos.forEach((v,i) => writeVideoEntry_(body, v, i+1));
  }
  body.appendHorizontalRule();
}

function writeVideoEntry_(body, video, num) {
  body.appendParagraph(`${num}.  ${video.title}`)
      .setHeading(DocumentApp.ParagraphHeading.HEADING2);

  const meta = [
    video.duration    && `⏱ ${video.duration}`,
    video.views       && `👁 ${video.views} views`,
    video.likes       && `👍 ${video.likes} likes`,
    video.comments    && `💬 ${video.comments} comments`,
    video.publishedAt && `📅 ${formatDate_(new Date(video.publishedAt))}`,
  ].filter(Boolean);
  if (meta.length)
    body.appendParagraph(meta.join("   |   "))
        .setFontSize(10).setForegroundColor("#5f6368").setIndentStart(20);

  if (video.description) {
    const snip = video.description.replace(/\n/g," ").substring(0,220)
               + (video.description.length>220?"…":"");
    body.appendParagraph(snip).setFontSize(11).setIndentStart(20).setForegroundColor("#202124");
  }

  const wp  = body.appendParagraph(`▶  Watch: ${video.url}`);
  wp.setFontSize(11).setIndentStart(20);
  const wt  = wp.editAsText(), pre = "▶  Watch: ";
  wt.setLinkUrl(pre.length, pre.length+video.url.length-1, video.url);
  wt.setForegroundColor(pre.length, pre.length+video.url.length-1, "#1a73e8");

  if (INCLUDE_TRANSCRIPT) {
    if (video.transcript) {
      body.appendParagraph("📝  Transcript excerpt:")
          .setFontSize(11).setBold(true).setIndentStart(20).setForegroundColor("#37474f");
      body.appendParagraph(video.transcript)
          .setFontSize(10).setIndentStart(30).setForegroundColor("#455a64");
      const trunc = video.transcript.endsWith("[…]");
      body.appendParagraph(
        `(${video.transcript.length.toLocaleString()} chars`
        + (trunc ? ` — truncated. Raise TRANSCRIPT_MAX_CHARS for more.` : " — full transcript") + ")"
      ).setFontSize(9).setItalic(true).setForegroundColor("#9e9e9e").setIndentStart(30);
    } else {
      body.appendParagraph("📝  No captions available for this video.")
          .setFontSize(10).setItalic(true).setForegroundColor("#9e9e9e").setIndentStart(20);
    }
  }
  body.appendParagraph("");
}

function writeDocFooter_(body, total, tc) {
  body.appendParagraph(
    `✅  ${total} videos indexed  •  ${tc} transcripts pulled  •  ${formatDate_(new Date())}`
  ).setAlignment(DocumentApp.HorizontalAlignment.CENTER)
   .setFontSize(10).setForegroundColor("#5f6368").setItalic(true);
}


// ── HELPERS ───────────────────────────────────────────────────

function getOrCreateDoc_() {
  if (REUSE_DOC_ID) {
    try { return DocumentApp.openById(REUSE_DOC_ID); }
    catch(_) { Logger.log("REUSE_DOC_ID not found — creating new."); }
  }
  const doc = DocumentApp.create(`AI Video Digest — ${formatDate_(new Date())}`);
  Logger.log("New doc: " + doc.getUrl());
  return doc;
}

function fetchJson_(url) {
  try {
    const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) return null;
    return JSON.parse(r.getContentText());
  } catch(e) { return null; }
}

function parseDuration_(iso) {
  if (!iso) return "";
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return iso;
  return [m[1]&&m[1]+"h",m[2]&&m[2]+"m",m[3]&&m[3]+"s"].filter(Boolean).join(" ")||"0s";
}

function formatNumber_(n) { return n==null?"":Number(n).toLocaleString("en-US"); }

function formatDate_(d) {
  if (!d||isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-AU",{day:"2-digit",month:"short",year:"numeric"});
}

function validateApiKey_() {
  if (!YOUTUBE_API_KEY || YOUTUBE_API_KEY === "YOUR_YOUTUBE_API_KEY")
    throw new Error("⛔  Set YOUTUBE_API_KEY before running.");
}

function setupWeeklyTrigger() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === "buildAIVideoDigest")
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("buildAIVideoDigest")
    .timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(8).create();
  Logger.log("✅ Weekly trigger — every Monday 8am.");
}