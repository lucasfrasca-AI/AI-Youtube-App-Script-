# AI YouTube App Script

A Google Apps Script that automatically pulls recent videos from curated AI/ML YouTube channels, fetches their transcripts, and compiles everything into a formatted Google Doc — ready to drop into NotebookLM or use as a research digest.

## What It Does

- Queries 6 AI/ML YouTube channels via the YouTube Data API v3
- Fetches the top 5 most relevant videos per channel
- Extracts transcripts using a two-strategy approach (HTML scrape → iOS InnerTube fallback)
- Writes a structured Google Doc with video metadata, links, and transcript excerpts
- Optionally runs on a weekly Monday trigger

## Channels Included

| Channel | Focus |
|---|---|
| Andrej Karpathy | LLM architecture, Zero to Hero series |
| IBM Technology | Enterprise AI and cloud |
| Harvard CS50 | Academic AI and data science |
| 3Blue1Brown | Visual mathematics for neural networks |
| DeepLearning.AI | Andrew Ng's AI updates and courses |
| Computerphile | AI safety, logic, computer science |

## Setup

1. Open [Google Apps Script](https://script.google.com) and create a new project
2. Paste the contents of `Code.js`
3. Enable the **YouTube Data API v3** in Google Cloud Console
4. Set your API key in **Project Settings → Script Properties**:
   - Key: `API_KEY`
5. Run `buildAIVideoDigest()` to generate your first doc

## Configuration

At the top of `Code.js`:

```js
const VIDEOS_PER_CHANNEL   = 5;      // Videos fetched per channel
const TRANSCRIPT_MAX_CHARS = 4000;   // Transcript truncation limit
const INCLUDE_TRANSCRIPT   = true;   // Set false to skip transcripts
const REUSE_DOC_ID         = "";     // Set a Doc ID to overwrite an existing doc
```

## API Key Security

The API key is **not stored in this file**. Set it via:

**Apps Script → Project Settings → Script Properties → `API_KEY`**

Then access it in code with:
```js
const API_KEY = PropertiesService.getScriptProperties().getProperty("API_KEY");
```

## Optional: Weekly Trigger

Run `setupWeeklyTrigger()` once to schedule the digest every Monday at 8am.
