import crypto from 'crypto';
import type { RubikMosaicConfig } from '../data/rubikMosaicTypes.ts';

const WORKFLOW_FILE = 'render-rubik.yml';
const STATUS_CACHE_MS = 10_000;

export interface CloudExportRun {
  id: number;
  name: string;
  displayTitle: string;
  status: string;
  conclusion: string | null;
  createdAt: string;
  updatedAt: string;
  htmlUrl: string;
  jobId: string | null;
  completedJobs: number;
  totalJobs: number;
  progressPct: number;
  downloadUrl: string | null;
  fileSizeBytes: number;
}

export interface CloudExportStatusResponse {
  configured: boolean;
  repo: string;
  branch: string;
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
  const repo = (process.env.GITHUB_REPO || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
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

async function ghFetch(
  apiPath: string,
  token: string,
  init: RequestInit = {}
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
    signal: AbortSignal.timeout(20_000),
  });
}

let statusCache: { at: number; data: CloudExportStatusResponse } | null = null;

export function clearCloudStatusCache(): void {
  statusCache = null;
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
  const runsRes = await ghFetch(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/actions/workflows/${WORKFLOW_FILE}/runs?per_page=8`,
    env.token
  );

  if (runsRes.status === 401 || runsRes.status === 403) {
    const data: CloudExportStatusResponse = {
      configured: true,
      repo: env.repo,
      branch: env.branch,
      missing: [],
      tokenValid: false,
      message: 'GitHub token was rejected. Check that Actions & Contents have Read/Write permission.',
      runs: [],
    };
    statusCache = { at: Date.now(), data };
    return data;
  }

  if (runsRes.status === 404) {
    const data: CloudExportStatusResponse = {
      configured: true,
      repo: env.repo,
      branch: env.branch,
      missing: [],
      tokenValid: true,
      message: 'Workflow file not pushed to GitHub yet. Click GitHub sync to push the new files.',
      runs: [],
    };
    statusCache = { at: Date.now(), data };
    return data;
  }

  if (!runsRes.ok) {
    throw new Error(`GitHub API error (HTTP ${runsRes.status})`);
  }

  const runsJson = (await runsRes.json()) as {
    workflow_runs?: Array<{
      id: number;
      name: string;
      display_title: string;
      status: string;
      conclusion: string | null;
      created_at: string;
      updated_at: string;
      html_url: string;
    }>;
  };

  // Fetch recent releases once to match direct MP4 downloads
  const releaseByTag = new Map<string, { url: string; size: number }>();
  try {
    const relRes = await ghFetch(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/releases?per_page=20`,
      env.token
    );
    if (relRes.ok) {
      const releases = (await relRes.json()) as Array<{
        tag_name: string;
        assets?: Array<{ name: string; browser_download_url: string; size: number }>;
      }>;
      for (const rel of releases) {
        const mp4 = rel.assets?.find((a) => a.name.toLowerCase().endsWith('.mp4'));
        if (mp4 && mp4.browser_download_url) {
          releaseByTag.set(rel.tag_name, { url: mp4.browser_download_url, size: mp4.size || 0 });
        }
      }
    }
  } catch {
    // non-fatal
  }

  // Enrich up to 6 recent runs with job counts
  const rawRuns = (runsJson.workflow_runs || []).slice(0, 6);
  const runs: CloudExportRun[] = await Promise.all(
    rawRuns.map(async (r) => {
      let completedJobs = 0;
      let totalJobs = 0;
      let jobId = extractJobIdFromTitle(r.display_title || '');
      try {
        const jRes = await ghFetch(
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/actions/runs/${r.id}/jobs?per_page=30`,
          env.token
        );
        if (jRes.ok) {
          const jJson = (await jRes.json()) as {
            total_count?: number;
            jobs?: Array<{ status: string; name: string }>;
          };
          const jobs = jJson.jobs || [];
          totalJobs = jJson.total_count || jobs.length;
          completedJobs = jobs.filter((j) => j.status === 'completed').length;
        }
      } catch {
        // non-fatal
      }

      const progressPct =
        r.status === 'completed'
          ? 100
          : totalJobs > 0
            ? Math.min(96, Math.max(5, Math.round((completedJobs / totalJobs) * 100)))
            : r.status === 'in_progress'
              ? 8
              : 2;

      const rel = jobId ? releaseByTag.get(`cloud-render-${jobId}`) : undefined;
      return {
        id: r.id,
        name: r.name,
        displayTitle: r.display_title,
        status: r.status,
        conclusion: r.conclusion,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        htmlUrl: r.html_url,
        jobId,
        completedJobs,
        totalJobs,
        progressPct,
        downloadUrl: rel?.url ?? null,
        fileSizeBytes: rel?.size ?? 0,
      };
    })
  );

  // If a release exists without matching jobId in title, try matching by createdAt order later (already safe)
  const data: CloudExportStatusResponse = {
    configured: true,
    repo: env.repo,
    branch: env.branch,
    missing: [],
    tokenValid: true,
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

export async function startCloudExportJob(args: {
  config: RubikMosaicConfig;
  bgmUrl?: string;
  parts?: number;
}): Promise<{ jobId: string; title: string; repo: string; parts: number; actionsUrl: string }> {
  const env = getEnvConfig();
  if (!env.configured) {
    throw new Error(`Cloud Render not configured. Missing: ${env.missing.join(', ')}`);
  }

  const [owner, repoName] = env.repo.split('/');
  const jobId = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const parts = Math.max(1, Math.min(10, Math.round(Number(args.parts) || 10)));
  const title = `Rubik ${args.config.cols}x${args.config.rows} ${args.config.orientation === 'vertical' ? '9:16' : '16:9'} (${jobId})`;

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
      ...args.config,
      // Don't bloat config.json with raw base64 data URLs when image is uploaded as a file
      imageUrl: imageRepoPath ? '' : args.config.imageUrl,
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

  const dispatchRes = await ghFetch(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/actions/workflows/${WORKFLOW_FILE}/dispatches`,
    env.token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ref: env.branch,
        inputs: {
          job_id: jobId,
          parts: String(parts),
        },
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
    actionsUrl: `https://github.com/${env.repo}/actions/workflows/${WORKFLOW_FILE}`,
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
