import type { Request, Response } from 'express';
interface AuthRequest extends Request {
    user?: {
        userId: string | number;
        username: string;
        role?: string;
    };
}
export declare const requireAdmin: (req: AuthRequest, res: Response, next: Function) => Response<any, Record<string, any>> | undefined;
export declare const requireAdminOrSelf: (req: AuthRequest, res: Response, next: Function) => Response<any, Record<string, any>> | undefined;
export {};
//# sourceMappingURL=adminMiddleware.d.ts.map