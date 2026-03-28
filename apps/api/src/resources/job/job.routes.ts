import { routeUtil } from 'utils';

import get from './actions/get';
import list from './actions/list';
import remove from './actions/remove';
import stats from './actions/stats';
import update from './actions/update';

const publicRoutes = routeUtil.getRoutes([]);
const privateRoutes = routeUtil.getRoutes([list, get, stats, update, remove]);
const adminRoutes = routeUtil.getRoutes([]);

export default {
  publicRoutes,
  privateRoutes,
  adminRoutes,
};
