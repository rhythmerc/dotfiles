vim.api.nvim_create_autocmd("FileType", {
	pattern = "TelescopeResults",
	callback = function(ctx)
		vim.api.nvim_buf_call(ctx.buf, function()
			vim.fn.matchadd("TelescopeParent", "\t\t.*$")
			vim.api.nvim_set_hl(0, "TelescopeParent", { link = "Comment" })
		end)
	end,
})

local function filenameFirst(_, path)
	local tail = vim.fs.basename(path)
	local parent = vim.fs.dirname(path)
	if parent == "." then return tail end
	return string.format("%s\t\t%s", tail, parent)
end

return {
	'nvim-telescope/telescope.nvim', 
	version = '*',
	dependencies = {
		'nvim-lua/plenary.nvim',
		-- optional but recommended
		{ 'nvim-telescope/telescope-fzf-native.nvim', build = 'make' },
	},
	opts = {
      defaults = {
        path_display = filenameFirst,
        dynamic_preview_title = true,
        layout_strategy = 'vertical',
        layout_config = {
          prompt_position = 'bottom',
          height = 0.95,
        }
      }
    },
	keys = {
		{ '<leader>pf', function() require('telescope.builtin').find_files() end, desc = "Find files" },
		{ '<leader>ps', function() require('telescope.builtin').live_grep() end, desc = "Live grep" },
		{ '<C-p>', function() require('telescope.builtin').git_files() end, desc = "Git files" },
		{ "gr", function() require('telescope.builtin').lsp_references() end, desc = "Go to references" },
	}
}
