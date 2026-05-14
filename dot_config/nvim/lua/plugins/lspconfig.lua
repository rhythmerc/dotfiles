return {
	'https://github.com/neovim/nvim-lspconfig',
	init = function()
		vim.diagnostic.config({ virtual_text = true, underline = true })
	end,
	keys = {
		{ "gd", vim.lsp.buf.definition, desc = "Go to definition" },
		{ "<leader>lr", vim.lsp.buf.rename, desc = "LSP rename" },
		{ "<leader>la", vim.lsp.buf.code_action, desc = "LSP actions" }, 
		{ "<leader>lf", vim.diagnostic.open_float, desc = "LSP diagnostic float" },
	},
	dependencies = {
		"folke/lazydev.nvim"
	},
}
