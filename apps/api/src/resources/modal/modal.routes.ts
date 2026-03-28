import { routeUtil } from 'utils';

import convert from './actions/convert';
import hunyuan3d from './actions/hunyuan3d';
import puppeteer from './actions/puppeteer';
import sam3dBody from './actions/sam3d-body';
import sam3dObjects from './actions/sam3d-objects';
import sam3dSceneAlign from './actions/sam3d-scene-align';
import unirig from './actions/unirig';
import uploadMedia from './actions/upload-media';

const publicRoutes = routeUtil.getRoutes([]);
const privateRoutes = routeUtil.getRoutes([
  uploadMedia,
  hunyuan3d,
  sam3dBody,
  sam3dObjects,
  sam3dSceneAlign,
  unirig,
  puppeteer,
  convert,
]);
const adminRoutes = routeUtil.getRoutes([]);

export default {
  publicRoutes,
  privateRoutes,
  adminRoutes,
};
