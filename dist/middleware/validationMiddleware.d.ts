import Joi from 'joi';
import type { Request, Response } from 'express';
export declare const registerSchema: Joi.ObjectSchema<any>;
export declare const loginSchema: Joi.ObjectSchema<any>;
export declare const serviceSchema: Joi.ObjectSchema<any>;
export declare const reviewSchema: Joi.ObjectSchema<any>;
export declare const reservationSchema: Joi.ObjectSchema<any>;
export declare const reservationUpdateSchema: Joi.ObjectSchema<any>;
export declare const validate: (schema: Joi.ObjectSchema) => (req: Request, res: Response, next: Function) => Response<any, Record<string, any>> | undefined;
export declare const validateParams: (schema: Joi.ObjectSchema) => (req: Request, res: Response, next: Function) => Response<any, Record<string, any>> | undefined;
//# sourceMappingURL=validationMiddleware.d.ts.map