/**
 * UI component for browsing and searching Apex classes and triggers in the org.
 * Allows users to search, select, and load Apex source into the parser/visualizer.
 */
import { useEffect, useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertCircle, Loader2 } from 'lucide-react';
import {
  listApexClasses,
  listApexTriggers,
  getApexClass,
  getApexTrigger,
  searchByName,
  type ApexSourceItem,
} from '../api/apexSourceBrowserService';
import { useExplorerStore } from '../store/explorerStore';
import { parseApexToGraph } from '../parsing/apexToGraph';

export function ApexSourceBrowser() {
  const [classes, setClasses] = useState<ApexSourceItem[]>([]);
  const [triggers, setTriggers] = useState<ApexSourceItem[]>([]);
  const [classSearch, setClassSearch] = useState('');
  const [triggerSearch, setTriggerSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedTab, setSelectedTab] = useState('classes');

  const setGraph = useExplorerStore((state) => state.setGraph);
  const setParseErrors = useExplorerStore((state) => state.setParseErrors);

  const loadOrgSourceList = async () => {
    setLoading(true);
    setError(null);
    try {
      const [classesList, triggersList] = await Promise.all([
        listApexClasses(),
        listApexTriggers(),
      ]);
      setClasses(classesList);
      setTriggers(triggersList);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  // Load classes and triggers on mount (safe to call in effect for data fetching)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadOrgSourceList();
  }, []);

  const handleSelectClass = async (classItem: ApexSourceItem) => {
    try {
      setLoading(true);
      setError(null);
      const record = await getApexClass(classItem.id);
      const { graph, errors } = parseApexToGraph(record.body, record.name);
      setGraph(graph);
      setParseErrors(errors);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectTrigger = async (triggerItem: ApexSourceItem) => {
    try {
      setLoading(true);
      setError(null);
      const record = await getApexTrigger(triggerItem.id);
      const { graph, errors } = parseApexToGraph(record.body, record.name);
      setGraph(graph);
      setParseErrors(errors);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const filteredClasses = searchByName(classes, classSearch);
  const filteredTriggers = searchByName(triggers, triggerSearch);

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Browse Org Apex</CardTitle>
        <CardDescription>
          Search and load Apex classes or triggers from your org to visualize as flowcharts.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {error && (
          <Alert variant="destructive" className="mb-4">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {loading && !classes.length && !triggers.length ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin" />
            <span className="ml-2 text-gray-600">Loading Apex source list...</span>
          </div>
        ) : (
          <Tabs value={selectedTab} onValueChange={setSelectedTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="classes">
                Classes ({filteredClasses.length})
              </TabsTrigger>
              <TabsTrigger value="triggers">
                Triggers ({filteredTriggers.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="classes" className="space-y-3 mt-4">
              <Input
                placeholder="Search classes by name..."
                value={classSearch}
                onChange={(e) => setClassSearch(e.target.value)}
                className="mb-3"
              />
              {filteredClasses.length === 0 ? (
                <div className="text-center py-6 text-gray-500">
                  {classes.length === 0 ? 'No classes found in org' : 'No matching classes'}
                </div>
              ) : (
                <div className="max-h-96 overflow-y-auto border rounded-md">
                  <div className="space-y-1">
                    {filteredClasses.map((classItem) => (
                      <button
                        key={classItem.id}
                        onClick={() => handleSelectClass(classItem)}
                        className="w-full text-left px-3 py-2 hover:bg-blue-50 flex items-center justify-between"
                        disabled={loading}
                      >
                        <span className="font-mono text-sm">{classItem.name}</span>
                        <span className="text-xs text-gray-500 hidden sm:inline">
                          {classItem.id.substring(0, 8)}...
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={loadOrgSourceList}
                disabled={loading}
              >
                Refresh
              </Button>
            </TabsContent>

            <TabsContent value="triggers" className="space-y-3 mt-4">
              <Input
                placeholder="Search triggers by name..."
                value={triggerSearch}
                onChange={(e) => setTriggerSearch(e.target.value)}
                className="mb-3"
              />
              {filteredTriggers.length === 0 ? (
                <div className="text-center py-6 text-gray-500">
                  {triggers.length === 0 ? 'No triggers found in org' : 'No matching triggers'}
                </div>
              ) : (
                <div className="max-h-96 overflow-y-auto border rounded-md">
                  <div className="space-y-1">
                    {filteredTriggers.map((triggerItem) => (
                      <button
                        key={triggerItem.id}
                        onClick={() => handleSelectTrigger(triggerItem)}
                        className="w-full text-left px-3 py-2 hover:bg-blue-50 flex items-center justify-between"
                        disabled={loading}
                      >
                        <span className="font-mono text-sm">{triggerItem.name}</span>
                        <span className="text-xs text-gray-500 hidden sm:inline">
                          {triggerItem.id.substring(0, 8)}...
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={loadOrgSourceList}
                disabled={loading}
              >
                Refresh
              </Button>
            </TabsContent>
          </Tabs>
        )}
      </CardContent>
    </Card>
  );
}
