import type { Request, Response } from 'express';
interface AuthRequest extends Request {
    user?: {
        userId: string | number;
        username: string;
        role?: string;
    };
}
export declare const requireRole: (requiredRole: string) => (req: AuthRequest, res: Response, next: Function) => Response<any, Record<string, any>> | undefined;
export declare const requireBusiness: (req: AuthRequest, res: Response, next: Function) => Response<any, Record<string, any>> | undefined;
export declare const requireClient: (req: AuthRequest, res: Response, next: Function) => Response<any, Record<string, any>> | undefined;
export {};
//# sourceMappingURL=roleMiddleware.d.ts.map