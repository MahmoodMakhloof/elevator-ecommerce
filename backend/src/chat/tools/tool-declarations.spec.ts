import { TOOL_DECLARATIONS, executeTool } from './tool-declarations';

describe('tool declarations', () => {
  it('declares the four MVP tools', () => {
    expect(TOOL_DECLARATIONS.map((t) => t.name).sort()).toEqual(
      ['add_to_cart', 'get_part_details', 'list_categories', 'search_parts'],
    );
    for (const decl of TOOL_DECLARATIONS) {
      expect(typeof decl.description).toBe('string');
      expect(decl.parameters.type).toBe('object');
    }
  });

  describe('executeTool', () => {
    const tools = {
      searchParts: jest.fn().mockResolvedValue([{ itemId: 'i1' }]),
      getPartDetails: jest.fn().mockResolvedValue({ itemId: 'i1' }),
      listCategories: jest.fn().mockResolvedValue(['محركات']),
      addToCart: jest.fn().mockResolvedValue({ ok: true }),
    } as any;

    it('routes each tool name to the matching service method', async () => {
      await executeTool(tools, 'search_parts', { query: 'موتور' });
      expect(tools.searchParts).toHaveBeenCalledWith({ query: 'موتور' });

      await executeTool(tools, 'add_to_cart', { itemId: 'i1', quantity: 2 });
      expect(tools.addToCart).toHaveBeenCalledWith({ itemId: 'i1', quantity: 2 });
    });

    it('returns an error object for an unknown tool', async () => {
      const res = await executeTool(tools, 'nope', {});
      expect(res).toEqual({ error: 'unknown tool: nope' });
    });
  });
});
