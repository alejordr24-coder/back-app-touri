import type { Request, Response } from 'express';
interface AuthRequest extends Request {
    user?: {
        userId: string | number;
        username: string;
        role?: string;
    };
}
export declare const addSocialMedia: (req: AuthRequest, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const getBusinessSocialMedia: (req: AuthRequest, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const updateSocialMedia: (req: AuthRequest, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const deleteSocialMedia: (req: AuthRequest, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const getPublicSocialMedia: (req: Request, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export {};
//# sourceMappingURL=socialMediaControler.d.ts.map