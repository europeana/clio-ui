describe('Filters Dynamic Operations Flow', () => {
  beforeEach(() => {
    cy.visit(`/`);
  });

  const sel = {
    listing: '.listing',
    row: '.sublisting',
    sublist: '.sublisting.run-list',
    opener: '.opener',
    date: '.last-cell .time',
    nav: '.result-nav',
    prevBtn: '.result-nav button:first-of-type',
    nextBtn: '.result-nav button:last-of-type'
  };

  it('show the list', () => {
    cy.get(sel.listing).should('exist');
    cy.get(sel.row).should('exist');
  });

  it('show the sub list', () => {
    cy.get(sel.sublist).should('not.exist');
    cy.get(sel.row).eq(1).find(sel.opener).click();
    cy.get(sel.sublist).should('exist');
  });

  it('preserves the dates!', () => {
    const currentMonth = new Intl.DateTimeFormat('en-GB', {
      month: 'short'
    }).format(new Date());
    const expectedDate = `20 ${currentMonth} 2026`;

    const checkDateValue = () => {
      cy.get(sel.row)
        .eq(1)
        .find(sel.date)
        .contains(expectedDate)
        .should('exist');
    };

    checkDateValue();
    cy.get(sel.row).eq(1).find(sel.opener).click();
    checkDateValue();
  });

  it('paginates forward and backward, updating the URL and grid contents', () => {
    const assertPage = (
      offset: number,
      rangeText: string,
      firstDataset: string,
      prevDisabled: boolean
    ) => {
      if (offset > 0) {
        cy.location('search').should('include', `offset=${offset}`);
        cy.location('search').should('include', 'limit=25');
      }
      cy.get(sel.prevBtn).should(
        prevDisabled ? 'be.disabled' : 'not.be.disabled'
      );
      cy.get(sel.nextBtn).should('not.be.disabled');
      cy.get(sel.nav).should('contain', rangeText);
      cy.get(sel.row).first().should('contain', firstDataset);
    };

    assertPage(0, '1 - 25', 'my_dataset_0', true);

    cy.get(sel.nextBtn).click();
    assertPage(25, '26 - 50', 'my_dataset_25', false);

    cy.get(sel.prevBtn).click();
    cy.location('search').should('include', 'offset=0');
    assertPage(0, '1 - 25', 'my_dataset_0', true);
  });
});
