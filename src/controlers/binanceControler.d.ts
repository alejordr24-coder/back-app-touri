import type { Request, Response } from 'express';
interface AuthRequest extends Request {
    user?: {
        userId: string | number;
        username: string;
        role?: string;
    };
}
export declare const createBinancePayment: (req: AuthRequest, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const verifyBinancePayment: (req: AuthRequest, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const binanceWebhook: (req: Request, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const refundBinancePayment: (req: AuthRequest, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const getBinancePaymentDetails: (req: AuthRequest, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const getSupportedCryptocurrencies: (req: Request, res: Response) => Promise<void>;
export {};
//# sourceMappingURL=binanceControler.d.ts.map