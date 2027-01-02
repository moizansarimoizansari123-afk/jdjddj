import crypto from 'crypto';
import type { RubikMosaicConfig } from '../data/rubikMosaicTypes.ts';

const WORKFLOW_FILE = 'render-rubik.yml';
const BLENDER_WORKFLOW_FILE = 'render-blender-shorts.yml';
const STATUS_CACHE_MS = 12_000;
const REPO_CACHE_MS = 120_000;
const LOG_CACHE_MS = 18_000;
const QUEUED_STALL_WARN_SEC = 120;

export type CloudEngine = 'remotion' | 'blender-shorts' | 'blender-long';
export type BlenderMode = 'still' | 'test5s' | 'full';

export interface CloudShardProgress {
  jobId: number;
  name: string;
  partIndex: number | null;
  status: string;
  conclusion: string | null;
  currentStep: string;
  startedAt: string | null;
  completedAt: string | null;
  elapsedSec: number;
  queuedSec: number;
  framesDone: number;
  framesTotal: number;
  framesRemaining: number;
  fps: number;
  etaSec: number;
  errorMessage: string | null;
}

export interface CloudPreviewAsset {
  name: string;
  label: string;
  url: string;
  size: number;
}

export interface CloudExportRun {
  id: number;
  name: string;
  displayTitle: string;
  status: string;
  conclusion: string | null;
  createdAt: string;
  updatedAt: string;
  elapsedSec: number;
  queuedSec: number;
  htmlUrl: string;
  jobId: string | null;
  completedJobs: number;
  inProgressJobs: number;
  queuedJobs: number;
  failedJobs: number;
  totalJobs: number;
  progressPct: number;
  framesDone: number;
  framesTotal: number;
  framesRemaining: number;
  combinedFps: number;
  etaSec: number;
  stage: string;
  stallWarning: string | null;
  shards: CloudShardProgress[];
  downloadUrl: string | null;
  fileSizeBytes: number;
  engine?: CloudEngine;
  blenderMode?: BlenderMode;
  assetType?: 'mp4' | 'png';
  previewAssets?: CloudPreviewAsset[];
}

export interface CloudExportStatusResponse {
  configured: boolean;
  repo: string;
  branch: string;
  isPrivate?: boolean;
  missing: string[];
  tokenValid?: boolean;
  message?: string;
  runs: CloudExportRun[];
}

function getEnvConfig(): {
  token: string;
  repo: string;
  branch: string;
  missing: string[];
  configured: boolean;
} {
  const token = (process.env.GITHUB_RENDER_TOKEN || '').trim();
  const repo = (process.env.GITHUB_REPO || '')
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const branch = (process.env.GITHUB_BRANCH || 'main').trim() || 'main';
  const missing: string[] = [];
  if (!token) missing.push('GITHUB_RENDER_TOKEN');
  if (!repo || !/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(repo)) missing.push('GITHUB_REPO');
  if (!/^[A-Za-z0-9._\/-]+$/.test(branch) || branch.includes('..')) missing.push('GITHUB_BRANCH');
  return {
    token,
    repo,
    branch,
    missing,
    configured: missing.length === 0,
  };
}

function extractJobIdFromTitle(title: string): string | null {
  const m = /([0-9]{10,}-[a-f0-9]{6})/i.exec(title);
  return m ? m[1] : null;
}

function extractPartIndex(jobName: string): number | null {
  const m = /render\s*\((\d+)\)/i.exec(jobName) || /shard\s*(\d+)/i.exec(jobName);
  return m ? Number(m[1]) : null;
}

async function ghFetch(
  apiPath: string,
  token: string,
  init: RequestInit = {},
  timeoutMs = 20_000
): Promise<Response> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'rubik-mosaic-video-studio',
    ...((init.headers as Record<string, string>) || {}),
  };
  return fetch(`https://api.github.com${apiPath}`, {
    ...init,
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });
}

let statusCache: { at: number; data: CloudExportStatusResponse } | null = null;
let repoMetaCache: { repo: string; at: number; isPrivate: boolean } | null = null;
const jobLogCache = new Map<number, { at: number; parsed: ParsedProgress | null }>();

interface ParsedProgress {
  framesDone: number;
  framesTotal: number;
  fps: number;
  etaSec: number;
  stage?: string;
  errorMessage?: string | null;
}

export function clearCloudStatusCache(includeRepoMeta = false): void {
  statusCache = null;
  if (includeRepoMeta) {
    repoMetaCache = null;
  }
}

async function getRepoIsPrivate(
  owner: string,
  repoName: string,
  repoKey: string,
  token: string,
  force = false
): Promise<boolean | undefined> {
  if (!force && repoMetaCache && repoMetaCache.repo === repoKey && Date.now() - repoMetaCache.at < REPO_CACHE_MS) {
    return repoMetaCache.isPrivate;
  }
  try {
    const res = await ghFetch(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`, token);
    if (res.ok) {
      const json = (await res.json()) as { private?: boolean };
      const isPrivate = Boolean(json.private);
      repoMetaCache = { repo: repoKey, at: Date.now(), isPrivate };
      return isPrivate;
    }
  } catch {
    // non-fatal
  }
  return undefined;
}

function parseProgressFromLogText(text: string): ParsedProgress | null {
  let latest: ParsedProgress | null = null;
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const idx = line.indexOf('__CLOUD_PROGRESS__');
    if (idx !== -1) {
      const jsonStr = line.slice(idx + '__CLOUD_PROGRESS__'.length).trim();
      try {
        const obj = JSON.parse(jsonStr) as Partial<ParsedProgress>;
        if (typeof obj.framesTotal === 'number' && obj.framesTotal > 0) {
          latest = {
            framesDone: Math.max(0, Math.min(obj.framesTotal, Math.round(obj.framesDone ?? 0))),
            framesTotal: Math.round(obj.framesTotal),
            fps: typeof obj.fps === 'number' && Number.isFinite(obj.fps) ? obj.fps : 0,
            etaSec: typeof obj.etaSec === 'number' && Number.isFinite(obj.etaSec) ? Math.max(0, Math.round(obj.etaSec)) : 0,
            stage: typeof obj.stage === 'string' ? obj.stage : undefined,
          };
        }
      } catch {
        // ignore partial line
      }
      continue;
    }
    const failIdx = line.indexOf('[CloudRender] FAILED:');
    if (failIdx !== -1) {
      latest = {
        framesDone: latest?.framesDone ?? 0,
        framesTotal: latest?.framesTotal ?? 0,
        fps: 0,
        etaSec: 0,
        errorMessage: line.slice(failIdx + '[CloudRender] FAILED:'.length).trim().slice(0, 220),
      };
    }
  }
  return latest;
}

async function fetchJobProgress(
  owner: string,
  repoName: string,
  jobId: number,
  token: string,
  allowCache = true
): Promise<ParsedProgress | null> {
  const cached = jobLogCache.get(jobId);
  if (allowCache && cached && Date.now() - cached.at < LOG_CACHE_MS) {
    return cached.parsed;
  }
  try {
    const res = await ghFetch(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/actions/jobs/${jobId}/logs`,
      token,
      {},
      12_000
    );
    if (!res.ok) {
      jobLogCache.set(jobId, { at: Date.now(), parsed: cached?.parsed ?? null });
      return cached?.parsed ?? null;
    }
    const text = await res.text();
    // Parse only the tail (last 120 KB) so large logs stay fast
    const tail = text.length > 120_000 ? text.slice(-120_000) : text;
    const parsed = parseProgressFromLogText(tail);
    jobLogCache.set(jobId, { at: Date.now(), parsed });
    return parsed;
  } catch {
    return cached?.parsed ?? null;
  }
}

export async function getCloudExportStatus(force = false): Promise<CloudExportStatusResponse> {
  const env = getEnvConfig();
  if (!env.configured) {
    return {
      configured: false,
      repo: env.repo,
      branch: env.branch,
      missing: env.missing,
      message: `Add ${env.missing.join(', ')} in AI Studio Settings → Secrets, then restart the app.`,
      runs: [],
    };
  }

  if (!force && statusCache && Date.now() - statusCache.at < STATUS_CACHE_MS) {
    return statusCache.data;
  }

  const [owner, repoName] = env.repo.split('/');
  const [remotionRunsRes, blenderRunsRes, isPrivate] = await Promise.all([
    ghFetch(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/actions/workflows/${WORKFLOW_FILE}/runs?per_page=8`,
      env.token
    ),
    ghFetch(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/actions/workflows/${BLENDER_WORKFLOW_FILE}/runs?per_page=8`,
      env.token
    ),
    getRepoIsPrivate(owner, repoName, env.repo, env.token, force),
  ]);

  if (remotionRunsRes.status === 401 || remotionRunsRes.status === 403) {
    const data: CloudExportStatusResponse = {
      configured: true,
      repo: env.repo,
      branch: env.branch,
      isPrivate,
      missing: [],
      tokenValid: false,
      message: 'GitHub token was rejected. Check that Actions & Contents have Read/Write permission.',
      runs: [],
    };
    statusCache = { at: Date.now(), data };
    return data;
  }

  if (remotionRunsRes.status === 404 && blenderRunsRes.status === 404) {
    const data: CloudExportStatusResponse = {
      configured: true,
      repo: env.repo,
      branch: env.branch,
      isPrivate,
      missing: [],
      tokenValid: true,
      message: 'Workflow file not pushed to GitHub yet. Click GitHub sync to push the new files.',
      runs: [],
    };
    statusCache = { at: Date.now(), data };
    return data;
  }

  if (!remotionRunsRes.ok && !blenderRunsRes.ok) {
    throw new Error(`GitHub API error (HTTP ${remotionRunsRes.status || blenderRunsRes.status})`);
  }

  type RawWorkflowRun = {
    id: number;
    name: string;
    path?: string;
    display_title: string;
    status: string;
    conclusion: string | null;
    created_at: string;
    updated_at: string;
    html_url: string;
  };

  const mergedRawRuns: RawWorkflowRun[] = [];
  if (remotionRunsRes.ok) {
    const rJson = (await remotionRunsRes.json()) as { workflow_runs?: RawWorkflowRun[] };
    mergedRawRuns.push(...(rJson.workflow_runs || []));
  }
  if (blenderRunsRes.ok) {
    const bJson = (await blenderRunsRes.json()) as { workflow_runs?: RawWorkflowRun[] };
    mergedRawRuns.push(...(bJson.workflow_runs || []));
  }
  mergedRawRuns.sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));

  // Fetch recent releases once to match direct MP4 / multi-PNG preview galleries
  const releaseByTag = new Map<
    string,
    { url: string; size: number; assetType: 'mp4' | 'png'; previews: CloudPreviewAsset[] }
  >();
  try {
    const relRes = await ghFetch(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/releases?per_page=15`,
      env.token
    );
    if (relRes.ok) {
      const releases = (await relRes.json()) as Array<{
        tag_name: string;
        assets?: Array<{ name: string; browser_download_url: string; size: number }>;
      }>;
      const formatPreviewLabel = (fname: string, idx: number): string => {
        const lower = fname.toLowerCase();
        if (lower.includes('hook')) return '1. Hook Drop';
        if (lower.includes('gather')) return '2. Gather Left';
        if (lower.includes('pickup')) return '3. Hand Pickup';
        if (lower.includes('placing')) return '4. Hand Placing';
        if (lower.includes('mid_solve')) return '2. Mid Solve';
        if (lower.includes('final')) return 'Final Hero';
        return `Scene ${idx + 1}`;
      };
      for (const rel of releases) {
        const mp4 = rel.assets?.find((a) => a.name.toLowerCase().endsWith('.mp4'));
        if (mp4 && mp4.browser_download_url) {
          releaseByTag.set(rel.tag_name, {
            url: mp4.browser_download_url,
            size: mp4.size || 0,
            assetType: 'mp4',
            previews: [],
          });
          continue;
        }
        const pngs = (rel.assets || [])
          .filter((a) => a.name.toLowerCase().endsWith('.png') && a.browser_download_url)
          .sort((a, b) => a.name.localeCompare(b.name));
        if (pngs.length > 0) {
          const previews = pngs.map((p, i) => ({
            name: p.name,
            label: formatPreviewLabel(p.name, i),
            url: p.browser_download_url,
            size: p.size || 0,
          }));
          const best = pngs.find((p) => p.name.includes('placing') || p.name.includes('final')) || pngs[0];
          releaseByTag.set(rel.tag_name, {
            url: best.browser_download_url,
            size: best.size || 0,
            assetType: 'png',
            previews,
          });
        }
      }
    }
  } catch {
    // non-fatal
  }

  const nowMs = Date.now();
  // Keep UI ultra-clean & lightweight: show only the single latest cloud render run!
  const rawRuns = mergedRawRuns.slice(0, 1);
  const runs: CloudExportRun[] = await Promise.all(
    rawRuns.map(async (r) => {
      const isBlender =
        (r.path || '').includes(BLENDER_WORKFLOW_FILE) ||
        (r.name || '').toLowerCase().includes('blender');
      const isLongTitle = (r.display_title || '').includes('16:9');
      const engine: CloudEngine = isBlender
        ? isLongTitle
          ? 'blender-long'
          : 'blender-shorts'
        : 'remotion';
      let blenderMode: BlenderMode | undefined;
      if (isBlender) {
        const dt = (r.display_title || '').toLowerCase();
        if (dt.includes('test5s')) blenderMode = 'test5s';
        else if (dt.includes('full')) blenderMode = 'full';
        else blenderMode = 'still';
      }
      const jobId = extractJobIdFromTitle(r.display_title || '');
      const createdMs = Date.parse(r.created_at) || nowMs;
      const updatedMs = Date.parse(r.updated_at) || nowMs;
      const runElapsedSec =
        r.status === 'completed'
          ? Math.max(0, Math.round((updatedMs - createdMs) / 1000))
          : Math.max(0, Math.round((nowMs - createdMs) / 1000));

      let shards: CloudShardProgress[] = [];
      let totalJobs = 0;

      try {
        const jRes = await ghFetch(
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/actions/runs/${r.id}/jobs?per_page=30`,
          env.token
        );
        if (jRes.ok) {
          const jJson = (await jRes.json()) as {
            total_count?: number;
            jobs?: Array<{
              id: number;
              name: string;
              status: string;
              conclusion: string | null;
              started_at: string | null;
              completed_at: string | null;
              created_at: string;
              steps?: Array<{ name: string; status: string; conclusion: string | null }>;
            }>;
          };
          const rawJobs = jJson.jobs || [];
          totalJobs = jJson.total_count || rawJobs.length;

          shards = await Promise.all(
            rawJobs.map(async (j): Promise<CloudShardProgress> => {
              const steps = j.steps || [];
              const activeStep = steps.find((s) => s.status === 'in_progress');
              const failedStep = steps.find((s) => s.conclusion === 'failure' || s.conclusion === 'timed_out');
              const lastDoneStep = [...steps].reverse().find((s) => s.status === 'completed');
              const currentStep =
                j.status === 'queued'
                  ? 'Waiting for GitHub runner...'
                  : j.status === 'completed'
                    ? j.conclusion === 'success'
                      ? 'Completed'
                      : failedStep
                        ? `Failed: ${failedStep.name}`
                        : j.conclusion || 'Completed'
                    : activeStep?.name || lastDoneStep?.name || 'Starting runner...';

              const jStartMs = j.started_at ? Date.parse(j.started_at) : null;
              const jDoneMs = j.completed_at ? Date.parse(j.completed_at) : null;
              const jCreatedMs = j.created_at ? Date.parse(j.created_at) : createdMs;
              const elapsedSec = jStartMs
                ? Math.max(0, Math.round(((jDoneMs ?? nowMs) - jStartMs) / 1000))
                : 0;
              const queuedSec =
                j.status === 'queued' ? Math.max(0, Math.round((nowMs - jCreatedMs) / 1000)) : 0;

              let framesDone = 0;
              let framesTotal = 0;
              let fps = 0;
              let etaSec = 0;
              let errorMessage: string | null = null;
              const partIndex = extractPartIndex(j.name);

              // Only inspect logs for active/failed render jobs to stay lightweight & fast
              const stepLower = activeStep?.name?.toLowerCase() || '';
              const shouldFetchLog =
                partIndex !== null &&
                ((j.status === 'in_progress' &&
                  (stepLower.includes('render shard') || stepLower.includes('render 3d shard'))) ||
                  (j.status === 'completed' && (j.conclusion === 'failure' || j.conclusion === 'timed_out')));

              if (shouldFetchLog) {
                const p = await fetchJobProgress(owner, repoName, j.id, env.token, !force);
                if (p) {
                  framesDone = p.framesDone;
                  framesTotal = p.framesTotal;
                  fps = p.fps;
                  etaSec = p.etaSec;
                  errorMessage = p.errorMessage ?? null;
                }
              }

              return {
                jobId: j.id,
                name: j.name,
                partIndex,
                status: j.status,
                conclusion: j.conclusion,
                currentStep,
                startedAt: j.started_at,
                completedAt: j.completed_at,
                elapsedSec,
                queuedSec,
                framesDone,
                framesTotal,
                framesRemaining: Math.max(0, framesTotal - framesDone),
                fps,
                etaSec,
                errorMessage,
              };
            })
          );
        }
      } catch {
        // non-fatal
      }

      const completedJobs = shards.filter((s) => s.status === 'completed').length;
      const inProgressJobs = shards.filter((s) => s.status === 'in_progress').length;
      const queuedJobs = shards.filter((s) => s.status === 'queued').length;
      const failedJobs = shards.filter(
        (s) => s.status === 'completed' && s.conclusion !== null && s.conclusion !== 'success' && s.conclusion !== 'skipped'
      ).length;

      const renderShards = shards.filter((s) => s.partIndex !== null);
      const framesTotal = renderShards.reduce((sum, s) => sum + s.framesTotal, 0);
      const framesDone = renderShards.reduce((sum, s) => sum + s.framesDone, 0);
      const combinedFps = Number(renderShards.reduce((sum, s) => sum + (s.status === 'in_progress' ? s.fps : 0), 0).toFixed(2));
      const maxShardEta = renderShards.reduce((mx, s) => Math.max(mx, s.status === 'in_progress' ? s.etaSec : 0), 0);
      const maxQueuedSec = shards.reduce((mx, s) => Math.max(mx, s.queuedSec), 0);

      const rel = jobId ? releaseByTag.get(`cloud-render-${jobId}`) : undefined;
      let stage = 'Queued on GitHub...';
      if (r.status === 'completed') {
        if (r.conclusion === 'success') {
          stage = rel?.assetType === 'png' || (isBlender && blenderMode === 'still')
            ? '3D preview still ready!'
            : 'MP4 ready to download!';
        } else {
          stage = `Stopped (${r.conclusion || 'failed'})`;
        }
      } else if (inProgressJobs > 0) {
        if (framesTotal > 0) {
          stage = `Rendering ${framesDone}/${framesTotal} frames across ${inProgressJobs} runner${inProgressJobs === 1 ? '' : 's'}...`;
        } else {
          const sample = shards.find((s) => s.status === 'in_progress');
          stage = sample ? `${sample.name}: ${sample.currentStep}` : `Running ${inProgressJobs} job(s)...`;
        }
      } else if (queuedJobs > 0) {
        stage = `Waiting for ${queuedJobs} free GitHub runner${queuedJobs === 1 ? '' : 's'} (${Math.floor(maxQueuedSec / 60)}m ${maxQueuedSec % 60}s)...`;
      }

      let stallWarning: string | null = null;
      if (r.status !== 'completed' && queuedJobs > 0 && maxQueuedSec >= QUEUED_STALL_WARN_SEC) {
        const mins = Math.max(1, Math.round(maxQueuedSec / 60));
        if (isPrivate === true && inProgressJobs > 0) {
          stallWarning = `Your repo (${env.repo}) is PRIVATE — GitHub caps private repos at ${inProgressJobs} parallel 2-vCPU jobs (so ${queuedJobs} shard(s) are waiting for ${mins}m). Make it PUBLIC in GitHub Settings to run all 10 faster 4-vCPU shards FREE with no minute limits!`;
        } else if (isPrivate === true) {
          stallWarning = `Your repo (${env.repo}) is PRIVATE! GitHub limits private repos (and may block runners without billing), causing ${queuedJobs} jobs to stay QUEUED (${mins}m). Switch visibility to Public in GitHub Settings to unlock free unlimited 4-vCPU runners.`;
        } else if (queuedJobs >= 6) {
          stallWarning = `${queuedJobs} jobs have been waiting for a free GitHub runner for ${mins} min. Try cancelling and using 4× Parallel, or wait a bit.`;
        } else {
          stallWarning = `Waiting for GitHub runners for ${mins} min. Check GitHub Actions tab for account limits or queue delays.`;
        }
      }

      let progressPct = 2;
      if (r.status === 'completed' && r.conclusion === 'success') {
        progressPct = 100;
      } else if (r.status === 'completed') {
        const succeeded = shards.filter((s) => s.status === 'completed' && s.conclusion === 'success').length;
        progressPct = totalJobs > 0 ? Math.min(99, Math.round((succeeded / totalJobs) * 100)) : 0;
      } else if (framesTotal > 0 && renderShards.length > 0) {
        const doneRenderCount = renderShards.filter((s) => s.status === 'completed').length;
        const avgFramePct =
          renderShards.reduce((sum, s) => {
            if (s.status === 'completed') return sum + 1;
            if (s.framesTotal > 0) return sum + s.framesDone / s.framesTotal;
            return sum;
          }, 0) / Math.max(1, renderShards.length);
        progressPct = Math.min(95, Math.max(5, Math.round(8 + avgFramePct * 84 + (doneRenderCount === renderShards.length ? 3 : 0))));
      } else if (totalJobs > 0) {
        progressPct = Math.min(96, Math.max(4, Math.round((completedJobs / totalJobs) * 100)));
      }

      return {
        id: r.id,
        name: r.name,
        displayTitle: r.display_title,
        status: r.status,
        conclusion: r.conclusion,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        elapsedSec: runElapsedSec,
        queuedSec: maxQueuedSec,
        htmlUrl: r.html_url,
        jobId,
        completedJobs,
        inProgressJobs,
        queuedJobs,
        failedJobs,
        totalJobs,
        progressPct,
        framesDone,
        framesTotal,
        framesRemaining: Math.max(0, framesTotal - framesDone),
        combinedFps,
        etaSec: maxShardEta,
        stage,
        stallWarning,
        shards,
        downloadUrl: rel?.url ?? null,
        fileSizeBytes: rel?.size ?? 0,
        engine,
        blenderMode,
        assetType: rel?.assetType,
        previewAssets: rel?.previews && rel.previews.length > 0 ? rel.previews : undefined,
      };
    })
  );

  let topMessage: string | undefined;
  if (isPrivate === true) {
    topMessage = `Notice: Repository "${env.repo}" is currently PRIVATE (capped at 5 slower 2-vCPU jobs & limited monthly minutes). Switch it to PUBLIC in GitHub Settings for unlimited free 4-vCPU 10× parallel rendering!`;
  }

  const data: CloudExportStatusResponse = {
    configured: true,
    repo: env.repo,
    branch: env.branch,
    isPrivate,
    missing: [],
    tokenValid: true,
    message: topMessage,
    runs,
  };
  statusCache = { at: Date.now(), data };
  return data;
}

async function putRepoFile(opts: {
  owner: string;
  repoName: string;
  branch: string;
  token: string;
  filePath: string;
  contentBase64: string;
  message: string;
}): Promise<void> {
  const encodedPath = opts.filePath.split('/').map(encodeURIComponent).join('/');
  const res = await ghFetch(
    `/repos/${encodeURIComponent(opts.owner)}/${encodeURIComponent(opts.repoName)}/contents/${encodedPath}`,
    opts.token,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: opts.message,
        content: opts.contentBase64,
        branch: opts.branch,
      }),
    }
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Failed to upload ${opts.filePath} to GitHub (HTTP ${res.status}): ${errText.slice(0, 180)}`);
  }
}

export async function cleanupOldCloudRuns(options?: { deleteReleases?: boolean }): Promise<{
  deletedRuns: number;
  deletedReleases: number;
}> {
  const env = getEnvConfig();
  if (!env.configured) return { deletedRuns: 0, deletedReleases: 0 };
  const [owner, repoName] = env.repo.split('/');
  let deletedRuns = 0;
  let deletedReleases = 0;

  for (const wf of [WORKFLOW_FILE, BLENDER_WORKFLOW_FILE]) {
    try {
      const res = await ghFetch(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/actions/workflows/${wf}/runs?per_page=25`,
        env.token
      );
      if (!res.ok) continue;
      const json = (await res.json()) as {
        workflow_runs?: Array<{ id: number; status: string }>;
      };
      const doneRuns = (json.workflow_runs || []).filter((r) => r.status === 'completed');
      await Promise.all(
        doneRuns.map(async (r) => {
          try {
            const del = await ghFetch(
              `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/actions/runs/${r.id}`,
              env.token,
              { method: 'DELETE' }
            );
            if (del.status === 204 || del.ok) deletedRuns += 1;
          } catch {
            // non-fatal
          }
        })
      );
    } catch {
      // non-fatal
    }
  }

  if (options?.deleteReleases) {
    try {
      const relRes = await ghFetch(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/releases?per_page=25`,
        env.token
      );
      if (relRes.ok) {
        const rels = (await relRes.json()) as Array<{ id: number; tag_name: string }>;
        const oldCloud = rels.filter((rel) => rel.tag_name.startsWith('cloud-render-'));
        await Promise.all(
          oldCloud.map(async (rel) => {
            try {
              const del = await ghFetch(
                `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/releases/${rel.id}`,
                env.token,
                { method: 'DELETE' }
              );
              if (del.status === 204 || del.ok) deletedReleases += 1;
            } catch {
              // non-fatal
            }
          })
        );
      }
    } catch {
      // non-fatal
    }
  }

  clearCloudStatusCache();
  return { deletedRuns, deletedReleases };
}

export async function startCloudExportJob(args: {
  config: RubikMosaicConfig;
  bgmUrl?: string;
  parts?: number;
  engine?: CloudEngine;
  blenderMode?: BlenderMode;
}): Promise<{ jobId: string; title: string; repo: string; parts: number; engine: CloudEngine; blenderMode?: BlenderMode; actionsUrl: string }> {
  const env = getEnvConfig();
  if (!env.configured) {
    throw new Error(`Cloud Render not configured. Missing: ${env.missing.join(', ')}`);
  }

  const engine: CloudEngine =
    args.engine === 'blender-long'
      ? 'blender-long'
      : args.engine === 'blender-shorts'
        ? 'blender-shorts'
        : 'remotion';
  const isBlender = engine === 'blender-shorts' || engine === 'blender-long';
  const blenderAspect = engine === 'blender-long' ? '16:9' : '9:16';
  const blenderMode: BlenderMode | undefined = isBlender
    ? args.blenderMode === 'test5s' || args.blenderMode === 'full'
      ? args.blenderMode
      : 'still'
    : undefined;
  const targetWorkflow = isBlender ? BLENDER_WORKFLOW_FILE : WORKFLOW_FILE;
  const effectiveConfig: RubikMosaicConfig = isBlender
    ? { ...args.config, orientation: engine === 'blender-long' ? 'landscape' : 'vertical' }
    : args.config;

  const [owner, repoName] = env.repo.split('/');
  const isPrivate = await getRepoIsPrivate(owner, repoName, env.repo, env.token, true);
  if (isPrivate === true) {
    throw new Error(
      `Your GitHub repo (${env.repo}) is PRIVATE. GitHub blocks free runners on private repos without billing. Go to GitHub → Settings → Change visibility → Public, then try again.`
    );
  }

  // Enforce single active cloud render across BOTH workflows (fail-safe: never skip if GitHub check errors!)
  const ACTIVE_STATUSES = new Set(['queued', 'in_progress', 'waiting', 'pending', 'requested']);
  for (const wf of [WORKFLOW_FILE, BLENDER_WORKFLOW_FILE]) {
    const activeRes = await ghFetch(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/actions/workflows/${wf}/runs?per_page=20`,
      env.token
    );
    if (!activeRes.ok) {
      throw new Error(
        `Could not verify existing GitHub renders (HTTP ${activeRes.status}). Wait a moment and try again so no active render is interrupted.`
      );
    }
    const activeJson = (await activeRes.json()) as {
      workflow_runs?: Array<{ id: number; display_title: string; status: string }>;
    };
    const running = (activeJson.workflow_runs || []).find((r) =>
      ACTIVE_STATUSES.has(String(r.status || '').toLowerCase())
    );
    if (running) {
      throw new Error(
        `A cloud render is already running (${running.display_title}). Wait for it to finish or cancel it first — only 1 cloud render runs at a time.`
      );
    }
  }

  // Auto-cleanup old completed runs & old releases before starting the fresh render!
  void cleanupOldCloudRuns({ deleteReleases: true }).catch(() => {});

  const jobId = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  // Public repo always uses full free 10× parallel speed automatically!
  const autoParts = 10;
  const parts = isBlender && blenderMode === 'still' ? (engine === 'blender-long' ? 5 : 3) : autoParts;
  const title = isBlender
    ? `Blender 3D ${engine === 'blender-long' ? 'Long' : 'Shorts'} (${blenderMode}) ${effectiveConfig.cols}x${effectiveConfig.rows} ${blenderAspect} (${jobId})`
    : `Rubik ${effectiveConfig.cols}x${effectiveConfig.rows} ${effectiveConfig.orientation === 'vertical' ? '9:16' : '16:9'} (${jobId})`;

  let imageRepoPath: string | undefined;
  const rawImg = args.config.imageUrl || '';
  if (rawImg.startsWith('data:')) {
    const m = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(rawImg);
    if (!m) {
      throw new Error('Unsupported custom image format for cloud render.');
    }
    const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
    const base64Clean = m[2].replace(/\s+/g, '');
    const byteLen = Math.floor((base64Clean.length * 3) / 4);
    if (byteLen > 5_500_000) {
      throw new Error('Custom image is too large (max ~5 MB for cloud render).');
    }
    imageRepoPath = `cloud-jobs/${jobId}/image.${ext}`;
    await putRepoFile({
      owner,
      repoName,
      branch: env.branch,
      token: env.token,
      filePath: imageRepoPath,
      contentBase64: base64Clean,
      message: `cloud-render: upload image for job ${jobId}`,
    });
  }

  const safeBgm = args.bgmUrl ? args.bgmUrl.split('?')[0] : undefined;
  const jobPayload = {
    jobId,
    title,
    createdAt: new Date().toISOString(),
    bgmUrl: safeBgm,
    imageRepoPath,
    config: {
      ...effectiveConfig,
      imageUrl: imageRepoPath ? '' : effectiveConfig.imageUrl,
    },
  };

  await putRepoFile({
    owner,
    repoName,
    branch: env.branch,
    token: env.token,
    filePath: `cloud-jobs/${jobId}/config.json`,
    contentBase64: Buffer.from(JSON.stringify(jobPayload, null, 2), 'utf8').toString('base64'),
    message: `cloud-render: queue job ${jobId}`,
  });

  const inputs: Record<string, string> = isBlender
    ? {
        job_id: jobId,
        render_mode: blenderMode || 'still',
        parts: String(parts),
        aspect_ratio: blenderAspect,
      }
    : {
        job_id: jobId,
        parts: String(parts),
      };

  const dispatchRes = await ghFetch(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/actions/workflows/${targetWorkflow}/dispatches`,
    env.token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ref: env.branch,
        inputs,
      }),
    }
  );

  if (dispatchRes.status !== 204 && !dispatchRes.ok) {
    const errText = await dispatchRes.text().catch(() => '');
    throw new Error(`Could not start GitHub workflow (HTTP ${dispatchRes.status}): ${errText.slice(0, 180)}`);
  }

  clearCloudStatusCache();
  return {
    jobId,
    title,
    repo: env.repo,
    parts,
    engine,
    blenderMode,
    actionsUrl: `https://github.com/${env.repo}/actions/workflows/${targetWorkflow}`,
  };
}

export async function cancelCloudExportRun(runId: number): Promise<void> {
  const env = getEnvConfig();
  if (!env.configured) {
    throw new Error('Cloud Render not configured.');
  }
  if (!Number.isInteger(runId) || runId <= 0) {
    throw new Error('Invalid run ID');
  }
  const [owner, repoName] = env.repo.split('/');
  const res = await ghFetch(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/actions/runs/${runId}/cancel`,
    env.token,
    { method: 'POST' }
  );
  if (!res.ok && res.status !== 202) {
    throw new Error(`Failed to cancel GitHub run (HTTP ${res.status})`);
  }
  clearCloudStatusCache();
}
