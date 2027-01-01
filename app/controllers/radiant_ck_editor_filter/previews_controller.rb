module RadiantCkEditorFilter
  # What some Radius code shows on a page, for the outline's preview: as a
  # visitor who isn't signed in would see it. Nothing can be saved by a tag
  # while it's drawn. The editor shows it in a frame that runs no scripts.
  class PreviewsController < ::ApplicationController
    LONGEST = 20_000

    def create
      return head :forbidden if SiteForms.limited?(current_user)

      code = params[:code].to_s
      return head :content_too_large if code.length > LONGEST

      render json: { html: shown(code) }
    rescue ActiveRecord::RecordNotFound
      head :not_found
    rescue StandardError, NotImplementedError => error
      logger.info("CKEditor preview: #{error.class}: #{error.message}")
      render json: { problem: error.is_a?(Radius::ParseError) || error.is_a?(::StandardTags::TagError) ? error.message : "" }
    end

    private

    def shown(code)
      page = drawn_page
      visitor = Rack::MockRequest.env_for("#{request.base_url}#{page.new_record? ? '/' : page.path}")
      page.request = ActionDispatch::Request.new(visitor)
      page.response = ActionDispatch::Response.new
      page.pagination_parameters = { page: 1 }
      as_a_visitor { ActiveRecord::Base.while_preventing_writes { page.send(:parse, code) } }
    end

    # The page being edited, or a new one under its parent.
    def drawn_page
      return ::Page.find(params[:page_id]) if params[:page_id].present?

      parent = ::Page.find(params[:parent_id]) if params[:parent_id].present?
      ::Page.new(parent: parent, title: "", slug: "", breadcrumb: "", created_at: Time.current, published_at: Time.current)
    end

    def as_a_visitor
      return yield unless defined?(::RadiantReader::Reader)

      reader = ::RadiantReader::Reader.current
      ::RadiantReader::Reader.current = nil
      yield
    ensure
      ::RadiantReader::Reader.current = reader if defined?(::RadiantReader::Reader)
    end
  end
end
