require "radiant/extension"

module RadiantCkEditorFilter
  # The CKEditor filter extension as a Radiant extension (Rails engine):
  # the "CKEditor" filter, and CKEditor 5 on the page edit page's parts and,
  # with the reader extension, the message form, wherever the filter is
  # chosen. The settings are on Radiant's settings page.
  class Engine < Rails::Engine
    include Radiant::Extension

    extension_name "CKEditor Filter"
    description    "CKEditor as a filter for page parts and reader messages."
    version        RadiantCkEditorFilter::VERSION
    url            "https://github.com/dsatch/radiant-ck_editor_filter-extension"

    # Where the editor's script, styles and Stimulus controller come from:
    # Radiant's admin loads scripts through its importmap, which runs every
    # controller pinned under controllers/.
    initializer "radiant_ck_editor_filter.assets" do |app|
      app.config.assets.paths << root.join("app/javascript") << root.join("vendor/javascript") << root.join("vendor/stylesheets")
    end

    initializer "radiant_ck_editor_filter.importmap", before: "importmap" do |app|
      app.config.importmap.paths << root.join("config/importmap.rb")
      app.config.importmap.cache_sweepers << root.join("app/javascript")
    end

    # Ahead of Radiant's own, as its admin routes take what's left.
    initializer "radiant_ck_editor_filter.routes" do |app|
      app.routes.prepend do
        post "admin/ck_editor/preview", to: "radiant_ck_editor_filter/previews#create", as: :admin_ck_editor_preview
      end
    end

    # The editor on the page parts, the message form and the settings page.
    ADMIN_REGIONS = [
      [:page, :edit, :part_controls, "radiant_ck_editor_filter/page_part_editor", {}],
      [:configuration, :show, :config, "radiant_ck_editor_filter/show_settings", {}],
      [:configuration, :edit, :form, "radiant_ck_editor_filter/edit_settings", {}]
    ].freeze
    MESSAGE_REGIONS = [[:message, :edit, :main, "radiant_ck_editor_filter/message_editor", {}]].freeze

    config.to_prepare do
      CkEditorFilter # as before, so it's among the filters
      MemberTextFilter
      RadiantCkEditorFilter::Settings.register(::Radiant::Config.definitions)
      RadiantCkEditorFilter::SiteTags.add
      RadiantCkEditorFilter::Engine.add_admin_regions
    end

    def self.add_admin_regions(admin = ::Radiant::AdminUI.instance)
      regions = ADMIN_REGIONS
      if defined?(::RadiantReader::Regions)
        ::RadiantReader::Regions.install(admin)
        regions += MESSAGE_REGIONS
      end
      regions.each do |set, view, region, partial, options|
        list = admin.public_send(set).public_send(view)
        list.add(region, partial, options) unless list[region].include?(partial)
      end
    end
  end
end
