import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './authMiddleware';
import { sendError } from '../utils/responseHandler';
import { hasAdminPrivileges } from '../utils/roleUtils';

export const requireAdmin = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    sendError(res, 'Authentication required', 401);
    return;
  }

  if (!hasAdminPrivileges(req.user)) {
    sendError(res, 'Forbidden. Administrator or Developer privileges required.', 403);
    return;
  }

  next();
};
