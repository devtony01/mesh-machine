import { routeUtil } from 'utils';

import create from './actions/create';
import get from './actions/get';
import list from './actions/list';
import remove from './actions/remove';
import update from './actions/update';

const publicRoutes = routeUtil.getRoutes([]);
const privateRoutes = routeUtil.getRoutes([list, create, get, update, remove]);
const adminRoutes = routeUtil.getRoutes([]);

export default {
  publicRoutes,
  privateRoutes,
  adminRoutes,
};
