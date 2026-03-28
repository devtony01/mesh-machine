export enum ScopeType {
  PUBLIC = 'PUBLIC',
  PRIVATE = 'PRIVATE',
}

export enum LayoutType {
  MAIN = 'MAIN',
  UNAUTHORIZED = 'UNAUTHORIZED',
  PUBLIC = 'PUBLIC',
}

export enum RoutePath {
  // Private paths
  Dashboard = '/dashboard',
  Studio = '/studio',
  Studio3D = '/studio/3d',
  StudioRig = '/studio/rig',
  StudioConvert = '/studio/convert',
  Profile = '/profile',
  Pricing = '/pricing',
  Home = '/',

  // Auth paths
  SignIn = '/sign-in',
  SignUp = '/sign-up',
  ForgotPassword = '/forgot-password',
  ResetPassword = '/reset-password',

  NotFound = '/404',
}

type RoutesConfiguration = {
  [routePath in RoutePath]: {
    scope?: ScopeType;
    layout?: LayoutType;
  };
};

export const routesConfiguration: RoutesConfiguration = {
  // Private routes
  [RoutePath.Dashboard]: {
    scope: ScopeType.PRIVATE,
    layout: LayoutType.MAIN,
  },
  [RoutePath.Studio]: {
    scope: ScopeType.PRIVATE,
  },
  [RoutePath.Studio3D]: {
    scope: ScopeType.PRIVATE,
  },
  [RoutePath.StudioRig]: {
    scope: ScopeType.PRIVATE,
  },
  [RoutePath.StudioConvert]: {
    scope: ScopeType.PRIVATE,
  },
  [RoutePath.Profile]: {
    scope: ScopeType.PRIVATE,
    layout: LayoutType.MAIN,
  },

  // Public routes
  [RoutePath.Pricing]: {
    scope: ScopeType.PRIVATE,
    layout: LayoutType.MAIN,
  },
  [RoutePath.Home]: {
    scope: ScopeType.PUBLIC,
    layout: LayoutType.PUBLIC,
  },

  // Auth routes
  [RoutePath.SignIn]: {
    scope: ScopeType.PUBLIC,
    layout: LayoutType.UNAUTHORIZED,
  },
  [RoutePath.SignUp]: {
    scope: ScopeType.PUBLIC,
    layout: LayoutType.UNAUTHORIZED,
  },
  [RoutePath.ForgotPassword]: {
    scope: ScopeType.PUBLIC,
    layout: LayoutType.UNAUTHORIZED,
  },
  [RoutePath.ResetPassword]: {
    scope: ScopeType.PUBLIC,
    layout: LayoutType.UNAUTHORIZED,
  },

  [RoutePath.NotFound]: {},
};
