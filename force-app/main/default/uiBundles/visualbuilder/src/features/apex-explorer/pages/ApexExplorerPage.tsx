import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { parseApexToGraph } from '../parsing/apexToGraph';
import { useExplorerStore } from '../store/explorerStore';
import { ApexFlowCanvas } from '../components/ApexFlowCanvas';
import { ApexSourceBrowser } from '../components/ApexSourceBrowser';
import { ApexLogPicker } from '../components/ApexLogPicker';
import { NavigationBreadcrumb } from '../components/NavigationBreadcrumb';
import { SecondaryApexPanel } from '../components/SecondaryApexPanel';
import { QuickOpenPalette } from '../components/QuickOpenPalette';

const SAMPLE_SOURCE = `public class AccountProcessor {
    public void processAccounts(List<Id> accountIds) {
        for (Id accId : accountIds) {
            Account acc = [SELECT Id, Name, AnnualRevenue FROM Account WHERE Id = :accId];
            if (acc.AnnualRevenue > 1000000) {
                acc.Rating = 'Hot';
                update acc;
            }
        }
    }
}`;

export default function ApexExplorerPage() {
  const [source, setSource] = useState('');
  const [fileName, setFileName] = useState('pasted.cls');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const parseErrors = useExplorerStore((state) => state.parseErrors);
  const setGraph = useExplorerStore((state) => state.setGraph);
  const setParseErrors = useExplorerStore((state) => state.setParseErrors);
  const setSourceText = useExplorerStore((state) => state.setSourceText);
  const hasGraph = useExplorerStore((state) => state.graph.nodes.length > 0);
  const secondaryPanelOpen = useExplorerStore((state) => state.secondaryIsOpen);

  const handleParse = (text: string, name: string) => {
    const { graph, errors } = parseApexToGraph(text, name);
    setGraph(graph);
    setParseErrors(errors);
    setSourceText(text);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleParse(source, fileName);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setSource(text);
      setFileName(file.name);
      handleParse(text, file.name);
    };
    reader.readAsText(file);
  };

  const loadSample = () => {
    setSource(SAMPLE_SOURCE);
    setFileName('AccountProcessor.cls');
    handleParse(SAMPLE_SOURCE, 'AccountProcessor.cls');
  };

  return (
    <>
      <QuickOpenPalette />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Apex Flow Explorer</h1>
        <p className="text-gray-600 mt-2">
          Paste, upload, or browse Apex classes and triggers to see them as interactive flowcharts,
          with SOQL/DML-in-loop issues flagged directly on the diagram.
        </p>
      </div>

      <Tabs defaultValue="browse" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="browse">Browse Org</TabsTrigger>
          <TabsTrigger value="paste">Paste / Upload</TabsTrigger>
        </TabsList>

        <TabsContent value="browse" className="mt-4">
          <ApexSourceBrowser />
        </TabsContent>

        <TabsContent value="paste" className="space-y-3">
          <form onSubmit={handleSubmit} className="space-y-3">
            <textarea
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="Paste Apex class or trigger source here..."
              className="w-full h-48 rounded-md border border-gray-300 p-3 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <div className="flex items-center gap-2">
              <Button type="submit" disabled={source.trim().length === 0}>
                Render diagram
              </Button>
              <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
                Upload .cls / .trigger
              </Button>
              <Button type="button" variant="ghost" onClick={loadSample}>
                Load sample
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".cls,.trigger"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>
          </form>
        </TabsContent>
      </Tabs>

      {parseErrors.length > 0 && (
        <Alert variant="destructive">
          <AlertTitle>{parseErrors.length} syntax issue(s) found</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-4">
              {parseErrors.map((err, i) => (
                <li key={i}>
                  Line {err.line}, column {err.column}: {err.message}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      <NavigationBreadcrumb />

      {secondaryPanelOpen ? (
        <div className="grid grid-cols-2 gap-4 min-h-[70vh]">
          <div>
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Primary View</h3>
            <ApexFlowCanvas />
          </div>
          <div>
            <SecondaryApexPanel />
          </div>
        </div>
      ) : (
        <ApexFlowCanvas />
      )}

      {hasGraph && (
        <div>
          <h2 className="text-lg font-semibold">Runtime overlay</h2>
          <p className="text-gray-600 mt-1 mb-3 text-sm">
            Overlay a captured debug log onto the diagram above to see actual loop iteration counts,
            SOQL/DML row counts and elapsed time, and at least one stitched async hand-off.
          </p>
          <ApexLogPicker />
        </div>
      )}
      </div>
    </>
  );
}
