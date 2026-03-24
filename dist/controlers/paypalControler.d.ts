import type { Request, Response } from 'express';
import '@paypal/checkout-server-sdk';
interface AuthRequest extends Request {
    user?: {
        userId: string | number;
        username: string;
        role?: string;
    };
}
export declare const createPayPalOrder: (req: AuthRequest, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const capturePayPalPayment: (req: AuthRequest, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const getPayPalOrderDetails: (req: AuthRequest, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const refundPayPalPayment: (req: AuthRequest, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const getUserPayments: (req: AuthRequest, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export {};
//# sourceMappingURL=paypalControler.d.ts.map