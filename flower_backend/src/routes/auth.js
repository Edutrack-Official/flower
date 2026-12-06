const { route } = require('../utils/http');
const { authenticate } = require('../middleware/auth');
const auth = require('../services/auth.service');

/** Sign-in, refresh, and the signed-in account. */

route('authLogin', ['POST'], 'auth/login', null, ({ body }) => auth.login(body));
route('authRefresh', ['POST'], 'auth/refresh', null, ({ body }) => auth.refresh(body));

route('authMe', ['GET'], 'auth/me', authenticate, ({ user }) => auth.publicUser(user));
route('authChangePassword', ['POST'], 'auth/change-password', authenticate, ({ user, body }) => auth.changePassword(user, body));
route('authUpdateProfile', ['PUT'], 'auth/profile', authenticate, ({ user, body }) => auth.updateProfile(user, body));
