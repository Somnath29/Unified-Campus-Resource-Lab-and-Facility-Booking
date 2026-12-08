export const RESOURCE_FALLBACK_IMAGE = '/images/resource-fallback.svg';
export const LAB_FALLBACK_IMAGE = '/images/lab-fallback.svg';
export const AVATAR_FALLBACK_IMAGE = '/images/avatar-fallback.svg';

/**
 * Returns a guaranteed-available local fallback image path for a campus resource.
 */
export function getResourceFallbackImage(category?: string): string {
  if (category === 'LAB') {
    return LAB_FALLBACK_IMAGE;
  }
  return RESOURCE_FALLBACK_IMAGE;
}

/**
 * Attaches an idempotent local fallback handler when a resource image fails to load.
 */
export function handleResourceImageError(
  event: React.SyntheticEvent<HTMLImageElement>,
  category?: string
): void {
  const img = event.currentTarget;
  const fallbackPath = getResourceFallbackImage(category);
  if (!img.dataset.fallbackApplied) {
    img.dataset.fallbackApplied = 'true';
    img.src = fallbackPath;
  }
}
