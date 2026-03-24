import type { Request, Response } from 'express';
interface AuthRequest extends Request {
    user?: {
        userId: string | number;
        username: string;
        role?: string;
    };
}
export declare const createReview: (req: AuthRequest, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const getServiceReviews: (req: Request, res: Response) => Promise<void>;
export declare const getMyReviews: (req: AuthRequest, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const updateReview: (req: AuthRequest, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const deleteReview: (req: AuthRequest, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export {};
//# sourceMappingURL=reviewsControler.d.ts.map