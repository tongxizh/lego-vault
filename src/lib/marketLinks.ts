/**
 * Normalize a LEGO set number for external catalog lookups.
 * Example: "10316-1" -> base "10316", catalog "10316-1"
 */
export function normalizeSetNumber(raw: string): { base: string; catalog: string } {
  const cleaned = raw.trim().toUpperCase().replace(/^#/, '');
  const base = cleaned.replace(/-\d+$/, '');
  const catalog = cleaned.includes('-') ? cleaned : `${base}-1`;
  return { base, catalog };
}

export interface MarketLink {
  label: string;
  shortLabel: string;
  url: string;
  description: string;
}

export function getMarketPriceLinks(setNumber: string, setName?: string): MarketLink[] {
  const { base, catalog } = normalizeSetNumber(setNumber);
  const ebayQuery = encodeURIComponent(`lego ${base}`);
  const legoSearch = encodeURIComponent(base);

  return [
    {
      label: 'BrickLink Price Guide',
      shortLabel: 'BrickLink',
      url: `https://www.bricklink.com/v2/catalog/catalogitem.page?S=${encodeURIComponent(catalog)}#T=P`,
      description: '6-month New & Used actual sold prices',
    },
    {
      label: 'BrickEconomy Valuation',
      shortLabel: 'BrickEconomy',
      url: `https://www.brickeconomy.com/set/${encodeURIComponent(catalog)}/`,
      description: 'Estimated market value & retirement trend',
    },
    {
      label: 'eBay Sold Listings',
      shortLabel: 'eBay Sold',
      url: `https://www.ebay.com/sch/i.html?_nkw=${ebayQuery}&LH_Sold=1&LH_Complete=1`,
      description: 'Recent completed US eBay sales',
    },
    {
      label: 'LEGO.com US',
      shortLabel: 'LEGO.com',
      url: `https://www.lego.com/en-us/search?q=${legoSearch}`,
      description: setName ? `Check official retail status for ${setName}` : 'Official MSRP & retirement status',
    },
  ];
}
