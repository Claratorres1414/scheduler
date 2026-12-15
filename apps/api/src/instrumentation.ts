import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { PrismaInstrumentation } from '@prisma/instrumentation';

const sdk = new NodeSDK({
  // docker-compose sets OTEL_SERVICE_NAME; `pnpm dev` doesn't, and the README's Grafana queries need this name.
  serviceName: process.env.OTEL_SERVICE_NAME ?? 'scheduler-api',
  instrumentations: [
    getNodeAutoInstrumentations({
      // The API makes no outbound calls; this keeps the OTLP exporter's own requests out.
      '@opentelemetry/instrumentation-http': {
        disableOutgoingRequestInstrumentation: true,
      },
      '@opentelemetry/instrumentation-fs': { enabled: false },
      '@opentelemetry/instrumentation-dns': { enabled: false },
      '@opentelemetry/instrumentation-net': { enabled: false },
      // Express 5 delegates to `router`, which would duplicate every Express span.
      '@opentelemetry/instrumentation-router': { enabled: false },
    }),
    new PrismaInstrumentation(),
  ],
});

sdk.start();

process.once('SIGTERM', () => {
  void sdk.shutdown().finally(() => process.exit(0));
});
