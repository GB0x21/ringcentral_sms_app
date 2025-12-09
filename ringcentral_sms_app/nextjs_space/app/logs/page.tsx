import LogsClient from './_components/logs-client';

export const metadata = {
  title: 'Logs de Operaciones - RingCentral SMS',
  description: 'Historial de operaciones y errores del sistema',
};

export default function LogsPage() {
  return (
    <div className="container mx-auto py-8 px-4">
      <LogsClient />
    </div>
  );
}
