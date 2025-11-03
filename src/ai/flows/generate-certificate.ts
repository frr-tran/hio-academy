/**
 * @fileOverview Schemas and types for the generate certificate flow.
 *
 * - GenerateCertificateInputSchema - Zod schema for the input of the generateCertificate function.
 * - GenerateCertificateInput - The input type for the generateCertificate function.
 * - GenerateCertificateOutputSchema - Zod schema for the output of the generateCertificate function.
 * - GenerateCertificateOutput - The return type for the generateCertificate function.
 */

import { z } from 'zod';

export const GenerateCertificateInputSchema = z.object({
  courseTitle: z.string().describe('The title of the course completed.'),
  userName: z.string().describe('The name of the user who completed the course.'),
  language: z.enum(['en', 'vi']).describe('The language for the generated message.'),
});
export type GenerateCertificateInput = z.infer<typeof GenerateCertificateInputSchema>;

export const GenerateCertificateOutputSchema = z.object({
  congratulatoryMessage: z.string().describe('A unique, encouraging, and congratulatory message for the certificate.'),
});
export type GenerateCertificateOutput = z.infer<typeof GenerateCertificateOutputSchema>;
