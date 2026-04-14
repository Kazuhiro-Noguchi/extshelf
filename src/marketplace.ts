import { MARKETPLACE_QUERY_FLAGS } from './shelfConstants';
import { isPreReleaseVersion } from './versionUtils';

interface MarketplaceVersionEntry {
	version?: string;
	flags?: string | number;
	properties?: Array<{ key?: string; value?: string }>;
	files?: Array<{ assetType?: string; source?: string }>;
}

function isMarketplacePreReleaseEntryByText(entry: MarketplaceVersionEntry): boolean {
	if (entry.version && isPreReleaseVersion(entry.version)) {
		return true;
	}

	if (typeof entry.flags === 'string' && entry.flags.toLowerCase().includes('prerelease')) {
		return true;
	}

	if (!Array.isArray(entry.properties)) {
		return false;
	}

	return entry.properties.some(property => {
		const key = property.key?.toLowerCase() ?? '';
		const value = property.value?.toLowerCase() ?? '';
		return key.includes('prerelease') && (value === 'true' || value === '1');
	});
}

function getManifestSource(entry: MarketplaceVersionEntry): string | undefined {
	const manifestFile = entry.files?.find(file => file.assetType === 'Microsoft.VisualStudio.Code.Manifest');
	if (!manifestFile?.source || manifestFile.source.trim().length === 0) {
		return undefined;
	}

	return manifestFile.source;
}

async function isMarketplacePreReleaseEntry(
	entry: MarketplaceVersionEntry,
	manifestPreviewCache: Map<string, boolean>,
): Promise<boolean> {
	if (isMarketplacePreReleaseEntryByText(entry)) {
		return true;
	}

	const manifestSource = getManifestSource(entry);
	if (!manifestSource) {
		return false;
	}

	const cached = manifestPreviewCache.get(manifestSource);
	if (typeof cached === 'boolean') {
		return cached;
	}

	try {
		const response = await fetch(manifestSource, {
			headers: {
				'Accept': 'application/json',
				'User-Agent': 'VSCode 1.0',
			},
		});

		if (!response.ok) {
			manifestPreviewCache.set(manifestSource, false);
			return false;
		}

		const manifest = await response.json() as { preview?: boolean };
		const isPreview = manifest.preview === true;
		manifestPreviewCache.set(manifestSource, isPreview);
		return isPreview;
	} catch {
		manifestPreviewCache.set(manifestSource, false);
		return false;
	}
}

export async function fetchLatestMarketplaceVersion(
	extensionId: string,
	installedVersion: string | undefined,
): Promise<string | undefined> {
	const installedIsPreRelease = Boolean(installedVersion && isPreReleaseVersion(installedVersion));
	const manifestPreviewCache = new Map<string, boolean>();
	const response = await fetch('https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery?api-version=7.2-preview.1', {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			'Accept': 'application/json;api-version=7.2-preview.1',
			'User-Agent': 'VSCode 1.0',
			'X-Market-Client-Id': 'VSCode 1.0',
		},
		body: JSON.stringify({
			filters: [
				{
					criteria: [{ filterType: 7, value: extensionId }],
					pageNumber: 1,
					pageSize: 1,
					sortBy: 0,
					sortOrder: 0,
				},
			],
			assetTypes: ['Microsoft.VisualStudio.Code.Manifest'],
			flags: MARKETPLACE_QUERY_FLAGS,
		}),
	});

	if (!response.ok) {
		return undefined;
	}

	const payload = await response.json() as {
		results?: Array<{
			extensions?: Array<{
				versions?: MarketplaceVersionEntry[];
			}>;
		}>;
	};

	const versions = payload.results?.[0]?.extensions?.[0]?.versions ?? [];
	for (const entry of versions) {
		const version = entry.version;
		if (!version) {
			continue;
		}

		if (!installedIsPreRelease && await isMarketplacePreReleaseEntry(entry, manifestPreviewCache)) {
			continue;
		}

		return version;
	}

	return undefined;
}
