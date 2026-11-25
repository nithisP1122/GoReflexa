import { Request, Response } from 'express';
import crypto from 'crypto';
import { AdminInvitation } from '../models/AdminInvitation';
import { User } from '../models/User';
import { AdminAction } from '../models/AdminAction';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import {
  recordFailedInvitationAttempt,
  resetInvitationAttempts,
} from '../middleware/invitationRateLimiter';

export const verifyInvitation = async (req: Request, res: Response): Promise<void> => {
  try {
    const { code, email } = req.body;

    if (!code || !email) {
      res.status(400).json({
        success: false,
        message: 'Both invitation code and invited email address are required.',
      });
      return;
    }

    const normCode = code.trim().toUpperCase();
    const normEmail = email.trim().toLowerCase();
    const codeHash = crypto.createHash('sha256').update(normCode).digest('hex');

    const invitation = await AdminInvitation.findOne({ codeHash });

    if (!invitation || invitation.invitedEmail !== normEmail) {
      recordFailedInvitationAttempt(req);
      res.status(400).json({
        success: false,
        message: 'Invalid or unrecognized administrator invitation credentials.',
      });
      return;
    }

    if (invitation.status === 'used') {
      res.status(400).json({
        success: false,
        message: 'This invitation code has already been redeemed.',
      });
      return;
    }

    if (invitation.status === 'revoked') {
      res.status(400).json({
        success: false,
        message: 'This invitation has been revoked by the system administrator.',
      });
      return;
    }

    if (invitation.expiresAt.getTime() < Date.now()) {
      invitation.status = 'expired';
      await invitation.save();
      res.status(400).json({
        success: false,
        message: 'This invitation code has expired. Please request a new invitation.',
      });
      return;
    }

    resetInvitationAttempts(req);

    res.status(200).json({
      success: true,
      message: 'Invitation code verified successfully.',
      data: {
        email: invitation.invitedEmail,
        codePrefix: invitation.codePrefix,
        expiresAt: invitation.expiresAt,
      },
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: 'Failed to verify invitation.',
      error: err.message,
    });
  }
};

export const activateAdminAccount = async (req: Request, res: Response): Promise<void> => {
  try {
    const { code, email, name, username, password } = req.body;

    if (!code || !email || !password) {
      res.status(400).json({
        success: false,
        message: 'Invitation code, email, and password are required for activation.',
      });
      return;
    }

    if (password.length < 6) {
      res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters.',
      });
      return;
    }

    const normCode = code.trim().toUpperCase();
    const normEmail = email.trim().toLowerCase();
    const codeHash = crypto.createHash('sha256').update(normCode).digest('hex');

    const invitation = await AdminInvitation.findOne({ codeHash });

    if (!invitation || invitation.invitedEmail !== normEmail) {
      recordFailedInvitationAttempt(req);
      res.status(400).json({
        success: false,
        message: 'Invalid or unrecognized administrator invitation credentials.',
      });
      return;
    }

    if (invitation.status !== 'pending') {
      res.status(400).json({
        success: false,
        message: `Invitation is no longer active (Status: ${invitation.status}).`,
      });
      return;
    }

    if (invitation.expiresAt.getTime() < Date.now()) {
      invitation.status = 'expired';
      await invitation.save();
      res.status(400).json({
        success: false,
        message: 'This invitation code has expired.',
      });
      return;
    }

    let user = await User.findOne({ email: normEmail });

    if (user) {
      // Upgrade existing account to admin
      user.role = 'admin';
      user.password = password; // Hashed by pre-save hook
      user.isActive = true;
      user.subscriptionStatus = 'active';
      if (name) user.name = name.trim();
      await user.save();
    } else {
      // Check username uniqueness - ensure max length constraint (<= 30 chars)
      const baseUser = (username && username.trim().toLowerCase()) || normEmail.split('@')[0].replace(/[^a-z0-9_]/g, '');
      const truncatedBase = baseUser.slice(0, 20) || 'admin';
      const randomSuffix = Math.floor(1000 + Math.random() * 9000);
      const finalUsername = `${truncatedBase}_${randomSuffix}`.slice(0, 30);

      const existingUserByUsername = await User.findOne({ username: finalUsername });
      const safeUsername = existingUserByUsername
        ? `${truncatedBase}_${Date.now().toString().slice(-4)}`.slice(0, 30)
        : finalUsername;

      user = await User.create({
        name: name ? name.trim() : 'Administrator',
        username: safeUsername,
        email: normEmail,
        password,
        role: 'admin',
        isActive: true,
        subscriptionStatus: 'active',
        termsAccepted: true,
        privacyAccepted: true,
        xp: 1500,
        level: 3,
        honorPoints: 500,
      });
    }

    // Mark invitation as used
    invitation.status = 'used';
    invitation.usedAt = new Date();
    invitation.usedBy = user._id as any;
    invitation.usedByEmail = user.email;
    await invitation.save();

    // Log admin audit action
    try {
      await AdminAction.create({
        admin: user._id,
        adminName: user.name,
        adminEmail: user.email,
        actionType: 'Admin Account Activated via Invitation',
        actionDate: new Date(),
        reviewStatus: 'Approved',
        rejectionReason: `Account activated using invitation code prefix: ${invitation.codePrefix}`,
      });
    } catch (e) {
      // Non-fatal audit log catch
    }

    resetInvitationAttempts(req);

    res.status(200).json({
      success: true,
      message: 'Administrator account activated successfully. Please sign in with your credentials.',
      data: {
        email: user.email,
        role: user.role,
      },
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: 'Failed to activate administrator account.',
      error: err.message,
    });
  }
};

export const listInvitations = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    // Automatically update expired pending invitations
    await AdminInvitation.updateMany(
      {
        status: 'pending',
        expiresAt: { $lt: new Date() },
      },
      {
        $set: { status: 'expired' },
      }
    );

    const invitations = await AdminInvitation.find()
      .sort({ createdAt: -1 })
      .select('-codeHash')
      .lean();

    res.status(200).json({
      success: true,
      data: invitations,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve invitations list.',
      error: err.message,
    });
  }
};

export const generateInvitation = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { invitedEmail, expiryHours = 48 } = req.body;

    if (!invitedEmail || typeof invitedEmail !== 'string') {
      res.status(400).json({
        success: false,
        message: 'A valid recipient email address is required.',
      });
      return;
    }

    const normEmail = invitedEmail.trim().toLowerCase();

    // Generate cryptographically random strong code: ADM-XXXX-XXXX-XXXX
    const b1 = crypto.randomBytes(2).toString('hex').toUpperCase();
    const b2 = crypto.randomBytes(2).toString('hex').toUpperCase();
    const b3 = crypto.randomBytes(2).toString('hex').toUpperCase();
    const plaintextCode = `ADM-${b1}-${b2}-${b3}`;

    const codeHash = crypto.createHash('sha256').update(plaintextCode).digest('hex');
    const codePrefix = `ADM-${b1}...`;

    const hours = Math.max(1, Math.min(720, Number(expiryHours) || 48)); // 1h to 30 days
    const expiresAt = new Date(Date.now() + hours * 3600 * 1000);

    const invitation = await AdminInvitation.create({
      codeHash,
      codePrefix,
      invitedEmail: normEmail,
      role: 'admin',
      status: 'pending',
      expiresAt,
      createdBy: req.user?._id,
      createdByName: req.user?.name || 'Super Administrator',
      createdByEmail: req.user?.email || 'admin@goreflexa.com',
    });

    // Log admin audit action
    try {
      await AdminAction.create({
        admin: req.user?._id,
        adminName: req.user?.name || 'Super Administrator',
        adminEmail: req.user?.email || 'admin@goreflexa.com',
        actionType: 'Admin Invitation Generated',
        actionDate: new Date(),
        reviewStatus: 'Approved',
        rejectionReason: `Generated invitation for ${normEmail} (Prefix: ${codePrefix}, Expires: ${expiresAt.toISOString()})`,
      });
    } catch (e) {}

    // Return the plaintext code ONLY in this initial creation response
    res.status(201).json({
      success: true,
      message: 'Administrator invitation code generated successfully.',
      data: {
        invitation: {
          _id: invitation._id,
          codePrefix: invitation.codePrefix,
          invitedEmail: invitation.invitedEmail,
          status: invitation.status,
          expiresAt: invitation.expiresAt,
          createdAt: invitation.createdAt,
          createdByName: invitation.createdByName,
        },
        plaintextCode,
      },
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: 'Failed to generate administrator invitation.',
      error: err.message,
    });
  }
};

export const revokeInvitation = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const invitation = await AdminInvitation.findById(id);

    if (!invitation) {
      res.status(404).json({
        success: false,
        message: 'Invitation not found.',
      });
      return;
    }

    if (invitation.status !== 'pending') {
      res.status(400).json({
        success: false,
        message: `Only pending invitations can be revoked. Current status is ${invitation.status}.`,
      });
      return;
    }

    invitation.status = 'revoked';
    invitation.revokedAt = new Date();
    invitation.revokedBy = req.user?._id as any;
    invitation.revokedByEmail = req.user?.email;
    await invitation.save();

    // Log admin audit action
    try {
      await AdminAction.create({
        admin: req.user?._id,
        adminName: req.user?.name || 'Super Administrator',
        adminEmail: req.user?.email || 'admin@goreflexa.com',
        actionType: 'Admin Invitation Revoked',
        actionDate: new Date(),
        reviewStatus: 'Rejected',
        rejectionReason: `Revoked invitation for ${invitation.invitedEmail} (Prefix: ${invitation.codePrefix})`,
      });
    } catch (e) {}

    res.status(200).json({
      success: true,
      message: 'Invitation revoked successfully.',
      data: {
        _id: invitation._id,
        status: invitation.status,
      },
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: 'Failed to revoke invitation.',
      error: err.message,
    });
  }
};

export const getInvitationAudit = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const auditLogs = await AdminAction.find({
      actionType: {
        $in: [
          'Admin Invitation Generated',
          'Admin Invitation Revoked',
          'Admin Account Activated via Invitation',
          'Admin Login',
        ],
      },
    })
      .sort({ actionDate: -1 })
      .limit(50)
      .lean();

    res.status(200).json({
      success: true,
      data: auditLogs,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve invitation audit logs.',
      error: err.message,
    });
  }
};
