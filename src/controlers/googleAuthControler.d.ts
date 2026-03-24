import type { Request, Response } from 'express';
export declare const googleLogin: (req: Request, res: Response) => Promise<void>;
export declare const googleCallback: (req: Request, res: Response) => Promise<void>;
export declare const googleSuccess: (req: Request, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
//# sourceMappingURL=googleAuthControler.d.ts.map