import { routeUtil } from 'utils';

import can from './actions/can';
import create from './actions/create';
import list from './actions/list';
import remove from './actions/remove';
import update from './actions/update';

const adminRoutes = routeUtil.getRoutes([create, list, update, remove]);
const privateRoutes = routeUtil.getRoutes([can]);

export default {
  adminRoutes,
  privateRoutes,
};
