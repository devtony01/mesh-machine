import analyticsService from './analytics/analytics.service';
import * as authService from './auth/auth.service';
import cloudStorageService from './cloud-storage/cloud-storage.service';
import emailService from './email/email.service';
import * as googleService from './google/google.service';
import modalService, { ModalSubmitResponse } from './modal/modal.service';
import paddleService from './paddle/paddle.service';
import socketService from './socket/socket.service';

export {
  analyticsService,
  authService,
  cloudStorageService,
  emailService,
  googleService,
  modalService,
  paddleService,
  socketService,
};
export type { ModalSubmitResponse };
