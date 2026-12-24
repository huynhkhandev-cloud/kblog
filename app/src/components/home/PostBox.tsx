import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { useI18n } from '../../lib/i18n'
import { IMAGE_TYPES } from '../../lib/media.upload'
import { spoken_name } from '../../lib/names'
import { Avatar } from '../article/Avatar'
import { Icon } from '../Icon'
import { CreatePostDialog } from './CreatePostDialog'

/** The writer's post box at the top of the feed: a prompt and shortcuts that open the "create post" window. */
export function PostBox({ name, on_published }: { name: string; on_published: () => void }) {
  const { t } = useI18n()
  const [photo, set_photo] = useState<File>()
  const dialog = useRef<HTMLDialogElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const open = () => dialog.current?.showModal()

  return (
    <section className="postbox lg lg-strong" aria-label={t('postbox.create')}>
      <div className="postbox-top">
        <Avatar name={name} />
        <button type="button" className="postbox-prompt" onClick={open}>{t('postbox.prompt', { name: spoken_name(name).split(' ').at(-1)! })}</button>
      </div>
      <div className="postbox-row">
        <button type="button" className="feed-action" onClick={() => picker.current?.click()}><Icon name="image" />{t('postbox.photo')}</button>
        <Link className="feed-action" to="/studio/new"><Icon name="pen" />{t('postbox.long')}</Link>
        <Link className="feed-action" to="/studio"><Icon name="bookmark" />{t('postbox.drafts')}</Link>
      </div>
      <input
        ref={picker} type="file" hidden accept={IMAGE_TYPES.join(',')}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          set_photo(file)
          if (!dialog.current?.open) open()
        }}
      />
      <CreatePostDialog ref={dialog} name={name} photo={photo} on_photo={set_photo} on_pick_photo={() => picker.current?.click()} on_published={on_published} />
    </section>
  )
}
