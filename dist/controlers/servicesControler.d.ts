import type { Request, Response } from 'express';
export declare const createService: (req: Request, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const getMyServices: (req: Request, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const updateService: (req: Request, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const deleteService: (req: Request, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const getAllServices: (req: Request, res: Response) => Promise<void>;
export declare const getServiceById: (req: Request, res: Response) => Promise<Response<any, Record<string, any>> | undefined>;
//# sourceMappingURL=servicesControler.d.ts.map