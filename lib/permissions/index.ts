export * from './types';

export * from './registry';

export * from './defaults';

export * from './hooks';

export * from './legacy-compat';


import { 
  PERMISSION_REGISTRY, 
  getPermissionMeta,
  getPagePermissions as getPages,
  getChildPermissions as getChildren,
  getPermissionsByCategory as getByCategory,
  isPermissionAvailableForTier as isTierAllowed,
  getLockedPermissionsForTier as getLockedForTier,
  CATEGORY_INFO,
} from './registry';

import { 
  getDefaultPermissions as getDefaults,
  getAllPermissionKeys as getAllKeys,
  createEmptyPermissions as createEmpty,
  mergeWithDefaults as mergeDefaults,
} from './defaults';

import {
  createPermissionHelpers as createHelpers,
  convertLegacyPermissions as convertLegacy,
  getRequiredPermissionForRoute as getRoutePermission,
  PAGE_PERMISSION_MAP,
} from './hooks';

export const Perms = {
  REGISTRY: PERMISSION_REGISTRY,
  CATEGORIES: CATEGORY_INFO,
  getMeta: getPermissionMeta,
  getPages,
  getChildren,
  getByCategory,
  
  isTierAllowed,
  getLockedForTier,
  
  getDefaults,
  getAllKeys,
  createEmpty,
  mergeDefaults,
  
  createHelpers,
  convertLegacy,
  getRoutePermission,
  PAGE_MAP: PAGE_PERMISSION_MAP,
};
