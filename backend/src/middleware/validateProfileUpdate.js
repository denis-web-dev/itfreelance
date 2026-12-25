import { validate } from './validate.js';
import { customerProfileSchema, freelancerProfileSchema } from '../schemas/profile.schema.js';

const forFreelancer = validate(freelancerProfileSchema);
const forCustomer = validate(customerProfileSchema);

// Схема выбирается по роли того, кто меняет свой профиль
export const validateProfileUpdate = (req, res, next) =>
	(req.user.role === 'FREELANCER' ? forFreelancer : forCustomer)(req, res, next);
