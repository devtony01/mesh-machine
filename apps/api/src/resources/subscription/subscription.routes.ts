import { routeUtil } from 'utils';

import cancel from './actions/cancel';
import getCurrent from './actions/get-current';
import getPrice from './actions/get-price';
import getProduct from './actions/get-product';
import listPrices from './actions/list-prices';
import listProducts from './actions/list-products';
import pause from './actions/pause';
import resume from './actions/resume';

const publicRoutes = routeUtil.getRoutes([listPrices, getPrice, listProducts, getProduct]);
const privateRoutes = routeUtil.getRoutes([getCurrent, pause, resume, cancel]);
const adminRoutes = routeUtil.getRoutes([]);

export default {
  publicRoutes,
  privateRoutes,
  adminRoutes,
};
