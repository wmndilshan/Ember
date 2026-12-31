-- AlterEnum
-- New flow / data nodes and app connectors.
ALTER TYPE "NodeType" ADD VALUE 'MERGE';
ALTER TYPE "NodeType" ADD VALUE 'EXECUTE_WORKFLOW';
ALTER TYPE "NodeType" ADD VALUE 'STOP';
ALTER TYPE "NodeType" ADD VALUE 'TEMPLATE';
ALTER TYPE "NodeType" ADD VALUE 'RSS_READ';
ALTER TYPE "NodeType" ADD VALUE 'WEBHOOK_RESPONSE';
ALTER TYPE "NodeType" ADD VALUE 'NOTION';
ALTER TYPE "NodeType" ADD VALUE 'TWILIO';
ALTER TYPE "NodeType" ADD VALUE 'SENDGRID';

-- AlterEnum
-- Credentials for the new app connectors.
ALTER TYPE "CredentialType" ADD VALUE 'NOTION';
ALTER TYPE "CredentialType" ADD VALUE 'TWILIO';
ALTER TYPE "CredentialType" ADD VALUE 'SENDGRID';
