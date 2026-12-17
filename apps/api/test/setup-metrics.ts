import { metrics } from '@opentelemetry/api';
import { MeterProvider } from '@opentelemetry/sdk-metrics';

// Sem um MeterProvider, o OpenTelemetry devolve o mesmo contador para todos os nomes,
// e não dá para verificar `created`, `conflicts` e `cancelled` separadamente.
metrics.setGlobalMeterProvider(new MeterProvider());
