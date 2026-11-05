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
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import {
  listApexClasses,
  listApexTriggers,
  searchByName,
  type ApexSourceItem,
} from '../api/apexSourceBrowserService';
import { useApexComponentLoader } from '../hooks/useApexComponentLoader';
import { RecentlyViewedList } from './RecentlyViewedList';
import { useSecondaryComponentLoader } from './SecondaryApexPanel';

const ITEMS_PER_PAGE = 25;

export function ApexSourceBrowser() {
  const [classes, setClasses] = useState<ApexSourceItem[]>([]);
  const [triggers, setTriggers] = useState<ApexSourceItem[]>([]);
  const [classSearch, setClassSearch] = useState('');
  const [triggerSearch, setTriggerSearch] = useState('');
  const [classPage, setClassPage] = useState(1);
  const [triggerPage, setTriggerPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedTab, setSelectedTab] = useState('classes');

  const { loadComponent, loading: componentLoading, error: componentError } = useApexComponentLoader();
  const { loadSecondaryComponent } = useSecondaryComponentLoader();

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

  const handleSelectClass = (classItem: ApexSourceItem) => {
    void loadComponent({ id: classItem.id, name: classItem.name, type: 'Class' });
  };

  const handleSelectTrigger = (triggerItem: ApexSourceItem) => {
    void loadComponent({ id: triggerItem.id, name: triggerItem.name, type: 'Trigger' });
  };

  const filteredClasses = searchByName(classes, classSearch);
  const filteredTriggers = searchByName(triggers, triggerSearch);
  const isBusy = loading || componentLoading;

  // Reset to page 1 when search changes
  useEffect(() => {
    setClassPage(1);
  }, [classSearch]);

  useEffect(() => {
    setTriggerPage(1);
  }, [triggerSearch]);

  // Paginate filtered results
  const classTotalPages = Math.ceil(filteredClasses.length / ITEMS_PER_PAGE);
  const triggerTotalPages = Math.ceil(filteredTriggers.length / ITEMS_PER_PAGE);

  const classStartIndex = (classPage - 1) * ITEMS_PER_PAGE;
  const classEndIndex = classStartIndex + ITEMS_PER_PAGE;
  const paginatedClasses = filteredClasses.slice(classStartIndex, classEndIndex);

  const triggerStartIndex = (triggerPage - 1) * ITEMS_PER_PAGE;
  const triggerEndIndex = triggerStartIndex + ITEMS_PER_PAGE;
  const paginatedTriggers = filteredTriggers.slice(triggerStartIndex, triggerEndIndex);

  // Helper to render pagination controls
  const renderPagination = (
    currentPage: number,
    totalPages: number,
    onPageChange: (page: number) => void
  ) => {
    if (totalPages <= 1) return null;

    const pages: (number | string)[] = [];
    const maxVisible = 5;
    const halfVisible = Math.floor(maxVisible / 2);

    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      pages.push(1);

      if (currentPage > halfVisible + 1) {
        pages.push('...');
      }

      const startPage = Math.max(2, currentPage - halfVisible);
      const endPage = Math.min(totalPages - 1, currentPage + halfVisible);

      for (let i = startPage; i <= endPage; i++) {
        pages.push(i);
      }

      if (currentPage < totalPages - halfVisible - 1) {
        pages.push('...');
      }

      pages.push(totalPages);
    }

    return (
      <Pagination className="mt-4">
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious
              onClick={() => {
                if (currentPage > 1) {
                  onPageChange(currentPage - 1);
                }
              }}
              className={currentPage === 1 ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
            />
          </PaginationItem>

          {pages.map((page, index) => (
            <PaginationItem key={index}>
              {page === '...' ? (
                <PaginationEllipsis />
              ) : (
                <PaginationLink
                  onClick={() => {
                    onPageChange(page as number);
                  }}
                  isActive={currentPage === page}
                  className="cursor-pointer"
                >
                  {page}
                </PaginationLink>
              )}
            </PaginationItem>
          ))}

          <PaginationItem>
            <PaginationNext
              onClick={() => {
                if (currentPage < totalPages) {
                  onPageChange(currentPage + 1);
                }
              }}
              className={currentPage === totalPages ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
            />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    );
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Browse Org Apex</CardTitle>
        <CardDescription>
          Search and load Apex classes or triggers from your org to visualize as flowcharts.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {(error || componentError) && (
          <Alert variant="destructive" className="mb-4">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>{error ?? componentError}</AlertDescription>
          </Alert>
        )}

        <RecentlyViewedList />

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
                <>
                  <div className="max-h-96 overflow-y-auto border rounded-md">
                    <div className="space-y-1">
                      {paginatedClasses.map((classItem) => (
                        <div
                          key={classItem.id}
                          className="w-full px-3 py-2 hover:bg-blue-50 flex items-center justify-between border-b border-gray-100 last:border-b-0"
                        >
                          <span className="font-mono text-sm flex-1 min-w-0 truncate">{classItem.name}</span>
                          <div className="flex items-center gap-1 flex-shrink-0 ml-2">
                            <Button
                              size="xs"
                              variant="ghost"
                              onClick={() => handleSelectClass(classItem)}
                              disabled={isBusy}
                              className="h-7 text-xs"
                            >
                              View
                            </Button>
                            <Button
                              size="xs"
                              variant="ghost"
                              onClick={() =>
                                void loadSecondaryComponent({
                                  id: classItem.id,
                                  name: classItem.name,
                                  type: 'Class',
                                })
                              }
                              disabled={isBusy}
                              className="h-7 text-xs"
                            >
                              Compare
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  {renderPagination(classPage, classTotalPages, setClassPage)}
                </>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={loadOrgSourceList}
                disabled={isBusy}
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
                <>
                  <div className="max-h-96 overflow-y-auto border rounded-md">
                    <div className="space-y-1">
                      {paginatedTriggers.map((triggerItem) => (
                        <div
                          key={triggerItem.id}
                          className="w-full px-3 py-2 hover:bg-blue-50 flex items-center justify-between border-b border-gray-100 last:border-b-0"
                        >
                          <span className="font-mono text-sm flex-1 min-w-0 truncate">{triggerItem.name}</span>
                          <div className="flex items-center gap-1 flex-shrink-0 ml-2">
                            <Button
                              size="xs"
                              variant="ghost"
                              onClick={() => handleSelectTrigger(triggerItem)}
                              disabled={isBusy}
                              className="h-7 text-xs"
                            >
                              View
                            </Button>
                            <Button
                              size="xs"
                              variant="ghost"
                              onClick={() =>
                                void loadSecondaryComponent({
                                  id: triggerItem.id,
                                  name: triggerItem.name,
                                  type: 'Trigger',
                                })
                              }
                              disabled={isBusy}
                              className="h-7 text-xs"
                            >
                              Compare
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  {renderPagination(triggerPage, triggerTotalPages, setTriggerPage)}
                </>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={loadOrgSourceList}
                disabled={isBusy}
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
