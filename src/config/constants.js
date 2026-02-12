/**
 * Backend constants for scalability (e.g. 1000+ concurrent users)
 */
export const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100
};

export const CACHE_TTL = {
  SHORT: 60,
  DEFAULT: 300,
  LONG: 900
};
