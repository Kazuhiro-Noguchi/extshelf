function compareVersionParts(left: string, right: string): number {
	const leftIsNumber = /^\d+$/.test(left);
	const rightIsNumber = /^\d+$/.test(right);

	if (leftIsNumber && rightIsNumber) {
		const leftNumber = Number(left);
		const rightNumber = Number(right);
		if (leftNumber === rightNumber) {
			return 0;
		}

		return leftNumber > rightNumber ? 1 : -1;
	}

	if (leftIsNumber) {
		return 1;
	}

	if (rightIsNumber) {
		return -1;
	}

	return left.localeCompare(right, undefined, { sensitivity: 'base' });
}

export function compareVersions(left: string, right: string): number {
	if (left === right) {
		return 0;
	}

	const leftParts = left.split(/[^0-9a-zA-Z]+/).filter(part => part.length > 0);
	const rightParts = right.split(/[^0-9a-zA-Z]+/).filter(part => part.length > 0);
	const maxLength = Math.max(leftParts.length, rightParts.length);

	for (let index = 0; index < maxLength; index += 1) {
		const leftPart = leftParts[index] ?? '0';
		const rightPart = rightParts[index] ?? '0';
		const comparison = compareVersionParts(leftPart, rightPart);
		if (comparison !== 0) {
			return comparison;
		}
	}

	return 0;
}

export function isPreReleaseVersion(version: string): boolean {
	const normalized = version.toLowerCase();
	return normalized.includes('-') || /(alpha|beta|preview|pre|rc)/.test(normalized);
}

export function normalizeInstalledVersionForUpdateCheck(version: string): string {
	const withoutBuildMetadata = version.split('+')[0];
	const withoutHyphenSuffix = withoutBuildMetadata.split('-')[0];
	return withoutHyphenSuffix.replace(/([._-]?)(alpha|beta|preview|pre|rc)\d*$/i, '');
}
