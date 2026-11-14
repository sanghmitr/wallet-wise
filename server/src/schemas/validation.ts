import { format, isValid, parseISO } from 'date-fns';
import { z } from 'zod';
export const isoDateSchema = z.string().refine((value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value)) && format(parseISO(value), 'yyyy-MM-dd') === value, 'Use a valid date in YYYY-MM-DD format.');
