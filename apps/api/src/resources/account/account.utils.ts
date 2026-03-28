import { removeFileByUrl,uploadPublicFile } from 'utils/file-upload.util';

import { BackendFile, User } from 'types';

export const removeAvatar = async (user: User) => {
  await removeFileByUrl(user.avatarUrl);
};

export const uploadAvatar = async (user: User, file: BackendFile): Promise<string> => {
  await removeAvatar(user);

  return uploadPublicFile(`avatars/${user._id}`, file);
};
