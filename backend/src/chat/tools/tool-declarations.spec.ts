import { TOOL_DECLARATIONS, executeTool } from './tool-declarations';

describe('tool declarations', () => {
  it('declares the chat tools', () => {
    expect(TOOL_DECLARATIONS.map((t) => t.name).sort()).toEqual(
      ['add_to_cart', 'estimate_lift_size', 'find_fault_code', 'get_company_info', 'get_maintenance_guide', 'get_part_details', 'get_part_knowledge', 'list_categories', 'note_learning', 'search_parts'],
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
      getMaintenanceGuide: jest.fn().mockReturnValue({ slug: 'الأوفرلود' }),
      getCompanyInfo: jest.fn().mockResolvedValue({ topic: 'payment', text: 'x' }),
      getPartKnowledge: jest.fn().mockReturnValue({ key: 'contactor' }),
    } as any;

    it('routes each tool name to the matching service method', async () => {
      await executeTool(tools, 'search_parts', { query: 'موتور' });
      expect(tools.searchParts).toHaveBeenCalledWith({ query: 'موتور' });

      await executeTool(tools, 'add_to_cart', { itemId: 'i1', quantity: 2 });
      expect(tools.addToCart).toHaveBeenCalledWith({ itemId: 'i1', quantity: 2 });

      await executeTool(tools, 'get_maintenance_guide', { slug: 'الأوفرلود' });
      expect(tools.getMaintenanceGuide).toHaveBeenCalledWith({ slug: 'الأوفرلود' });
    });

    it('routes the knowledge tools', async () => {
      await executeTool(tools, 'get_company_info', { topic: 'payment' });
      expect(tools.getCompanyInfo).toHaveBeenCalledWith({ topic: 'payment' });

      await executeTool(tools, 'get_part_knowledge', { type: 'contactor' });
      expect(tools.getPartKnowledge).toHaveBeenCalledWith({ type: 'contactor' });
    });

    it('offers get_company_info exactly the twelve topics', () => {
      const decl = TOOL_DECLARATIONS.find((t) => t.name === 'get_company_info')!;
      expect(decl.parameters.properties.topic.enum).toEqual([
        'payment', 'shipping', 'returns_warranty', 'quotes', 'services', 'used_market', 'cabins', 'studio', 'projects', 'platform', 'join', 'contact',
      ]);
      expect(decl.parameters.properties.topic.description).toContain('studio');
      expect(decl.parameters.properties.topic.description).toContain('platform');
      expect(decl.parameters.required).toEqual(['topic']);
    });

    it('tells the model hazardous-area photos come from the maintenance technician', () => {
      const decl = TOOL_DECLARATIONS.find((t) => t.name === 'get_part_knowledge')!;
      expect(decl.description).toContain('فني الصيانة');
      expect(decl.description).toContain('ماتطلبش من العميل يفتح');
    });

    it('returns an error object for an unknown tool', async () => {
      const res = await executeTool(tools, 'nope', {});
      expect(res).toEqual({ error: 'unknown tool: nope' });
    });
  });
});
