import { routeUtil } from 'utils';

import access from './actions/access';
import create from './actions/create';
import list from './actions/list';
import remove from './actions/remove';
import update from './actions/update';

const adminRoutes = routeUtil.getRoutes([create, list, update, remove]);
const privateRoutes = routeUtil.getRoutes([access]);

export default {
  adminRoutes,
  privateRoutes,
};
