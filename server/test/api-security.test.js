const assert = require('node:assert/strict');
const { after, test } = require('node:test');
const app = require('../src/app');
const { requireRole, requirePermission, requireVerifiedStudent } = require('../src/middleware/authz');
const { createSupabaseAuth } = require('../src/middleware/supabaseAuth');
const { submitStudentId } = require('../src/controllers/verificationController');
const {
  createExploreItem,
  createGroupPost,
  createGroupPostComment,
  createGroupPostChatMessage,
  createPostComment,
  createPost,
  createStory,
  createSavedCollection,
  createNotice,
  createEvent,
  deleteNotice,
  getEvents,
  getNotices,
  hidePost,
  getExploreItems,
  getGroupPosts,
  getGroupPostComments,
  getGroupPostChatMessages,
  getGroupPostChatMessageImage,
  getProfile,
  getPublicProfile,
  getProfileConnections,
  getPosts,
  getSavedPosts,
  getStories,
  getPostComments,
  getPostShares,
  likePostComment,
  likePost,
  restoreHiddenPost,
  savePost,
  sharePostWithFriends,
  setFavorite,
  setFollowing,
  sendFriendRequest,
  respondToFriendRequest,
  updateNotice,
  updatePost,
  deletePost,
  updateProfile,
} = require('../src/controllers/campusController');

const server = app.listen(0, '127.0.0.1');
const baseUrl = new Promise((resolve) => {
  server.once('listening', () => {
    resolve(`http://127.0.0.1:${server.address().port}`);
  });
});

after(() => new Promise((resolve, reject) => {
  server.close((error) => (error ? reject(error) : resolve()));
}));

const invoke = (handler, req) => {
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  let nextCalled = false;
  handler(req, res, () => {
    nextCalled = true;
  });
  return { ...res, nextCalled };
};

const invokeAsync = async (handler, req) => {
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  await handler(req, res, () => {});
  return res;
};

const friendClientFor = (friendIds = []) => ({
  from() {
    let filterColumn = '';
    return {
      select() { return this; },
      eq(column) {
        filterColumn = column;
        return this;
      },
      then(resolve, reject) {
        const data = filterColumn === 'requester_id'
          ? friendIds.map((recipient_id) => ({ recipient_id }))
          : friendIds.map((requester_id) => ({ requester_id }));
        return Promise.resolve({ data, error: null }).then(resolve, reject);
      },
    };
  },
});

const createPostAdmin = () => {
  const tables = new Map([
    ['campus_notices', []],
    ['campus_events', []],
    ['campus_explore_items', []],
    ['campus_group_posts', []],
    ['campus_group_post_comments', []],
    ['campus_posts', []],
    ['campus_stories', []],
    ['campus_post_media', []],
    ['campus_post_likes', []],
    ['campus_post_comments', []],
    ['campus_post_comment_likes', []],
    ['campus_saved_posts', []],
    ['campus_saved_collections', []],
    ['campus_post_shares', []],
    ['campus_follows', []],
    ['profiles', []],
    ['campus_hidden_posts', []],
  ]);
  const uploads = [];
  const matches = (row, filters) => filters.every(({ type, column, value }) => {
    if (type === 'eq') return row[column] === value;
    if (type === 'in') return value.includes(row[column]);
    if (type === 'neq') return row[column] !== value;
    if (type === 'gt') return row[column] > value;
    if (type === 'lte') return row[column] <= value;
    if (type === 'feedCursor') {
      return row.created_at < value.createdAt
        || (row.created_at === value.createdAt && row.id < value.id);
    }
    return true;
  });
  const refreshCount = (postId, table, column) => {
    const post = tables.get('campus_posts').find(({ id }) => id === postId);
    if (post) post[column] = tables.get(table).filter(({ post_id }) => post_id === postId).length;
  };
  const run = (table, operation, records, filters, sort, maxRows) => {
    const collection = tables.get(table);
    if (!collection) return { data: [], error: null };
    let affected;
    if (operation === 'insert' || operation === 'upsert') {
      const incoming = Array.isArray(records) ? records : [records];
      affected = incoming.map((item) => {
        const conflictColumns = table === 'campus_follows'
          ? ['follower_id', 'followed_id']
          : table === 'campus_post_comment_likes'
            ? ['comment_id', 'user_id']
            : ['post_id', 'user_id'];
        const conflict = collection.find((row) => conflictColumns.every((column) => (
          row[column] === item[column]
        )));
        if (operation === 'upsert' && conflict) {
          Object.assign(conflict, item);
          return conflict;
        }
        const now = new Date().toISOString();
        const inserted = {
          ...item,
          ...(['campus_notices', 'campus_events', 'campus_explore_items', 'campus_group_posts', 'campus_group_post_comments', 'campus_post_media', 'campus_post_comments', 'campus_saved_collections', 'campus_post_shares'].includes(table)
            ? { id: `00000000-0000-4000-8000-${String(collection.length + 1).padStart(12, '0')}` }
            : {}),
          ...(['campus_notices', 'campus_events', 'campus_explore_items', 'campus_group_posts', 'campus_group_post_comments', 'campus_saved_collections', 'campus_post_shares'].includes(table)
            ? { created_at: now }
            : {}),
          ...(table === 'campus_posts' ? {
            created_at: now,
            updated_at: now,
            likes_count: 0,
            comments_count: 0,
          } : {}),
          ...(table === 'campus_post_comments' ? { created_at: now } : {}),
        };
        if (table === 'campus_group_post_comments') {
          inserted.is_anonymous = item.is_anonymous !== false;
          if (inserted.is_anonymous) {
            const previousParticipant = collection.find((row) => (
              row.post_id === item.post_id
              && row.is_anonymous
              && row.created_by === item.created_by
              && row.anonymous_number
            ));
            inserted.anonymous_number = previousParticipant?.anonymous_number
              || collection.reduce((highest, row) => Math.max(highest, row.anonymous_number || 0), 0) + 1;
          } else {
            inserted.anonymous_number = null;
          }
        }
        collection.push(inserted);
        if (table === 'campus_post_likes') refreshCount(item.post_id, table, 'likes_count');
        if (table === 'campus_post_comments') refreshCount(item.post_id, table, 'comments_count');
        if (table === 'campus_post_comment_likes') {
          const comment = tables.get('campus_post_comments').find(({ id }) => id === item.comment_id)
          if (comment) {
            comment.likes_count = collection.filter(({ comment_id }) => comment_id === item.comment_id).length
          }
        }
        return inserted;
      });
    } else {
      const selected = collection.filter((row) => matches(row, filters));
      if (operation === 'update') {
        selected.forEach((row) => Object.assign(row, records));
        affected = selected;
      } else if (operation === 'delete') {
        affected = selected.slice();
        selected.forEach((row) => collection.splice(collection.indexOf(row), 1));
        if (table === 'campus_post_likes' || table === 'campus_post_comments') {
          affected.forEach((row) => refreshCount(
            row.post_id,
            table,
            table === 'campus_post_likes' ? 'likes_count' : 'comments_count'
          ));
        }
        if (table === 'campus_post_comment_likes') {
          affected.forEach((row) => {
            const comment = tables.get('campus_post_comments').find(({ id }) => id === row.comment_id)
            if (comment) {
              comment.likes_count = collection.filter(({ comment_id }) => comment_id === row.comment_id).length
            }
          })
        }
      } else {
        affected = selected;
      }
    }
    if (sort.length) {
      affected.sort((left, right) => {
        for (const ordering of sort) {
          const comparison = typeof left[ordering.column] === 'number'
            && typeof right[ordering.column] === 'number'
            ? left[ordering.column] - right[ordering.column]
            : String(left[ordering.column] || '').localeCompare(String(right[ordering.column] || ''));
          if (comparison) return comparison * (ordering.ascending ? 1 : -1);
        }
        return 0;
      });
    }
    return { data: maxRows ? affected.slice(0, maxRows) : affected, error: null };
  };

  return {
    tables,
    uploads,
    from(table) {
      let operation = 'select';
      let records = null;
      const filters = [];
      const sort = [];
      let maxRows = 0;
      const builder = {
        select() { return this; },
        insert(value) { operation = 'insert'; records = value; return this; },
        upsert(value) { operation = 'upsert'; records = value; return this; },
        update(value) { operation = 'update'; records = value; return this; },
        delete() { operation = 'delete'; return this; },
        eq(column, value) { filters.push({ type: 'eq', column, value }); return this; },
        neq(column, value) { filters.push({ type: 'neq', column, value }); return this; },
        gt(column, value) { filters.push({ type: 'gt', column, value }); return this; },
        lte(column, value) { filters.push({ type: 'lte', column, value }); return this; },
        in(column, value) { filters.push({ type: 'in', column, value }); return this; },
        order(column, options = {}) { sort.push({ column, ascending: options.ascending !== false }); return this; },
        or(expression) {
          const match = /^created_at\.lt\.([^,]+),and\(created_at\.eq\.([^,]+),id\.lt\.([^)]+)\)$/.exec(expression);
          if (match) {
            filters.push({
              type: 'feedCursor',
              value: { createdAt: match[1], id: match[3] },
            });
          }
          return this;
        },
        limit(value) { maxRows = value; return this; },
        async single() {
          const result = run(table, operation, records, filters, sort, maxRows);
          return { data: result.data[0] || null, error: result.error };
        },
        async maybeSingle() {
          const result = run(table, operation, records, filters, sort, maxRows);
          return { data: result.data[0] || null, error: result.error };
        },
        then(resolve, reject) {
          return Promise.resolve(run(table, operation, records, filters, sort, maxRows))
            .then(resolve, reject);
        },
      };
      return builder;
    },
    storage: {
      from(bucket) {
        return {
          async upload(path) {
            uploads.push({ bucket, path });
            return { data: {}, error: null };
          },
          async remove() { return { data: [], error: null }; },
          getPublicUrl(path) {
            return { data: { publicUrl: `https://storage.example/${bucket}/${path}` } };
          },
          async createSignedUrls(paths) {
            return {
              data: paths.map((path) => ({
                path,
                signedUrl: `https://storage.example/${bucket}/${path}`,
                error: null,
              })),
              error: null,
            };
          },
          async createSignedUrl(path) {
            return {
              data: { signedUrl: `https://storage.example/${bucket}/${path}` },
              error: null,
            };
          },
        };
      },
    },
  };
};

test('public reads work while unauthenticated writes fail closed', async () => {
  const base = await baseUrl;
  const groupsResponse = await fetch(`${base}/api/groups`);
  assert.equal(groupsResponse.status, 200);
  const groups = (await groupsResponse.json()).data;
  assert.ok(groups.some((group) => group.slug === 'general'));
  assert.ok(groups.some((group) => group.slug === 'discussion'));
  assert.ok(groups.some((group) => group.slug === 'confession'));

  const protectedRequests = [
    fetch(`${base}/api/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'should not be accepted', author: 'spoofed' }),
    }),
    fetch(`${base}/api/notices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'notice', content: 'unauthenticated' }),
    }),
    fetch(`${base}/api/notices/00000000-0000-4000-8000-000000000001`, {
      method: 'DELETE',
    }),
    fetch(`${base}/api/notices/00000000-0000-4000-8000-000000000001`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'unauthenticated update' }),
    }),
    fetch(`${base}/api/groups/general/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'unauthenticated' }),
    }),
    fetch(`${base}/api/groups/general/posts/00000000-0000-4000-8000-000000000001/chat/messages`),
    fetch(`${base}/api/groups/general/posts/00000000-0000-4000-8000-000000000001/chat/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'unauthenticated' }),
    }),
    fetch(`${base}/api/profile`),
    fetch(`${base}/api/users/00000000-0000-4000-8000-000000000001/profile`),
    fetch(`${base}/api/profile/connections?type=followers`),
    fetch(`${base}/api/saved/posts`),
    fetch(`${base}/api/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'spoofed profile' }),
    }),
    fetch(`${base}/api/verification/submissions`),
    fetch(`${base}/api/verification/submissions`, { method: 'POST' }),
  ];

  for (const response of await Promise.all(protectedRequests)) {
    assert.equal(response.status, 401);
    assert.equal((await response.json()).success, false);
  }
});

test('staff notices persist formal heading, date, and signatory details', async () => {
  const supabaseAdmin = createPostAdmin();
  const created = await invokeAsync(createNotice, {
    user: { id: 'notice-author', roles: ['staff'] },
    supabaseAdmin,
    body: {
      title: 'Campus examination schedule',
      content: 'Examinations begin at 10:00 AM in the main building.',
      institutionName: 'Amrit Science Campus',
      institutionAddress: 'Lainchaur, Kathmandu',
      issueDate: '2026-12-16',
      signatoryName: 'Campus Administration',
      designation: 'Campus Chief',
    },
  });

  assert.equal(created.statusCode, 201);
  assert.equal(created.body.data.institutionName, 'Amrit Science Campus');
  assert.equal(created.body.data.institutionAddress, 'Lainchaur, Kathmandu');
  assert.equal(created.body.data.issueDate, '2026-12-16');
  assert.equal(created.body.data.signatoryName, 'Campus Administration');
  assert.equal(created.body.data.designation, 'Campus Chief');
  assert.equal(Object.hasOwn(created.body.data, 'createdBy'), false);
  assert.equal(created.body.data.isOwner, true);

  const unauthorizedUpdate = await invokeAsync(updateNotice, {
    user: { id: 'another-staff-member', roles: ['staff'] },
    supabaseAdmin,
    params: { id: created.body.data.id },
    body: { title: 'Unauthorized edit' },
  });
  assert.equal(unauthorizedUpdate.statusCode, 403);

  const updated = await invokeAsync(updateNotice, {
    user: { id: 'notice-author', roles: ['staff'] },
    supabaseAdmin,
    params: { id: created.body.data.id },
    body: {
      title: 'Updated examination schedule',
      content: 'Examinations now begin at 11:00 AM.',
    },
  });
  assert.equal(updated.statusCode, 200);
  assert.equal(updated.body.data.title, 'Updated examination schedule');
  assert.equal(updated.body.data.content, 'Examinations now begin at 11:00 AM.');
  assert.equal(updated.body.data.issueDate, '2026-12-16');
  assert.equal(updated.body.data.signatoryName, 'Campus Administration');

  const listed = await invokeAsync(getNotices, { supabaseAdmin });
  assert.equal(
    listed.body.data.items.find((notice) => notice.id === created.body.data.id).title,
    'Updated examination schedule'
  );

  const unauthorizedDelete = await invokeAsync(deleteNotice, {
    user: { id: 'another-staff-member', roles: ['staff'] },
    supabaseAdmin,
    params: { id: created.body.data.id },
  });
  assert.equal(unauthorizedDelete.statusCode, 403);

  const deleted = await invokeAsync(deleteNotice, {
    user: { id: 'notice-author', roles: ['staff'] },
    supabaseAdmin,
    params: { id: created.body.data.id },
  });
  assert.equal(deleted.body.success, true);
  assert.equal(deleted.body.data.id, created.body.data.id);

  const adminTarget = await invokeAsync(createNotice, {
    user: { id: 'another-notice-author', roles: ['staff'] },
    supabaseAdmin,
    body: { title: 'Admin cleanup target', content: 'An admin can delete this notice.' },
  });
  const adminDelete = await invokeAsync(deleteNotice, {
    user: { id: 'campus-admin', roles: ['admin'] },
    supabaseAdmin,
    params: { id: adminTarget.body.data.id },
  });
  assert.equal(adminDelete.body.success, true);

  const legacyNotice = await invokeAsync(createNotice, {
    user: { id: 'legacy-notice-author', roles: ['staff'] },
    supabaseAdmin,
    body: { title: 'Legacy notice', content: 'Existing clients still work.' },
  });
  assert.equal(legacyNotice.statusCode, 201);
  assert.equal(legacyNotice.body.data.institutionName, 'Amrit Science Campus');
  assert.equal(legacyNotice.body.data.issueDate, '');

  const invalidDate = await invokeAsync(createNotice, {
    user: { id: 'notice-author' },
    supabaseAdmin,
    body: {
      title: 'Invalid date notice',
      content: 'This should not be published.',
      issueDate: '2026-02-31',
    },
  });
  assert.equal(invalidDate.statusCode, 400);
});

test('events persist public posters and allow image-only announcements', async () => {
  const supabaseAdmin = createPostAdmin();
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=',
    'base64'
  );
  const imageEvent = await invokeAsync(createEvent, {
    user: { id: 'event-publisher', roles: ['student'] },
    supabaseAdmin,
    body: { title: '', description: '', category: '', startsAt: '' },
    file: { mimetype: 'image/png', buffer: png },
  });

  assert.equal(imageEvent.statusCode, 201);
  assert.equal(imageEvent.body.data.title, '');
  assert.match(imageEvent.body.data.imageUrl, /^https:\/\/storage\.example\/event-posters\//);
  assert.equal(supabaseAdmin.uploads[0].bucket, 'event-posters');

  const textEvent = await invokeAsync(createEvent, {
    user: { id: 'event-publisher', roles: ['student'] },
    supabaseAdmin,
    body: { title: 'Campus lecture', description: 'A text-based event remains supported.' },
  });
  assert.equal(textEvent.statusCode, 201);
  assert.equal(textEvent.body.data.imageUrl, '');

  const listed = await invokeAsync(getEvents, { supabaseAdmin });
  assert.ok(listed.body.data.items.some((event) => event.id === imageEvent.body.data.id));

  const invalidImage = await invokeAsync(createEvent, {
    user: { id: 'event-publisher', roles: ['student'] },
    supabaseAdmin,
    body: { title: '', description: '' },
    file: { mimetype: 'image/png', buffer: Buffer.from('not an image') },
  });
  assert.equal(invalidImage.statusCode, 400);

  const emptyEvent = await invokeAsync(createEvent, {
    user: { id: 'event-publisher', roles: ['student'] },
    body: { title: '' },
  });
  assert.equal(emptyEvent.statusCode, 400);
});

test('notices and events use bounded cursor pages without dropping older records', async () => {
  const supabaseAdmin = createPostAdmin();
  for (const [table, kind] of [['campus_notices', 'notice'], ['campus_events', 'event']]) {
    const records = supabaseAdmin.tables.get(table);
    for (let index = 0; index < 52; index += 1) {
      records.push({
        id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
        title: `${kind}-${index}`,
        content: `${kind} content`,
        created_at: new Date(Date.UTC(2026, 0, 1, 0, 0, 52 - index)).toISOString(),
      });
    }
  }

  for (const [handler, table] of [
    [getNotices, 'campus_notices'],
    [getEvents, 'campus_events'],
  ]) {
    const firstPage = await invokeAsync(handler, { supabaseAdmin, query: {} });
    assert.equal(firstPage.statusCode, 200, JSON.stringify(firstPage.body));
    assert.equal(firstPage.body.data.items.length, 50);
    assert.ok(firstPage.body.data.nextCursor);

    const secondPage = await invokeAsync(handler, {
      supabaseAdmin,
      query: { cursor: firstPage.body.data.nextCursor },
    });
    assert.equal(secondPage.statusCode, 200, JSON.stringify(secondPage.body));
    assert.equal(secondPage.body.data.items.length, 2);
    assert.equal(secondPage.body.data.nextCursor, null);
    assert.equal(
      new Set([...firstPage.body.data.items, ...secondPage.body.data.items].map(({ id }) => id)).size,
      supabaseAdmin.tables.get(table).length
    );
  }

  const invalidCursor = await invokeAsync(getNotices, {
    supabaseAdmin,
    query: { cursor: '{"createdAt":"not-a-date","id":"invalid"}' },
  });
  assert.equal(invalidCursor.statusCode, 400);
});

test('student ID upload requires a valid image signature', async () => {
  const invalidMime = invoke(submitStudentId, {
    file: { mimetype: 'text/plain', buffer: Buffer.from('not an image') },
  });
  assert.equal(invalidMime.statusCode, 400);

  const invalidSignature = await invokeAsync(submitStudentId, {
    user: { id: 'student-1' },
    file: { mimetype: 'image/jpeg', buffer: Buffer.from('not a JPEG image') },
  });
  assert.equal(invalidSignature.statusCode, 400);
  assert.equal(invalidSignature.body.success, false);
});

test('notice role guard denies students and permits staff', () => {
  const guard = requireRole('staff', 'admin');
  assert.equal(invoke(guard, {}).statusCode, 401);
  assert.equal(invoke(guard, { user: { id: 'student-1', roles: ['student'] } }).statusCode, 403);
  assert.equal(invoke(guard, { user: { id: 'staff-1', roles: ['staff'] } }).nextCalled, true);
});

test('permission guard separates super-admin, reviewer, and staff access', () => {
  const identityGuard = requirePermission('review_identity');
  const noticeGuard = requirePermission('publish_notices');
  const roleGuard = requirePermission('manage_roles');

  assert.equal(invoke(identityGuard, { user: { id: 'reviewer-1', roles: ['verification_reviewer'] } }).nextCalled, true);
  assert.equal(invoke(identityGuard, { user: { id: 'owner-1', roles: ['super_admin'] } }).nextCalled, true);
  assert.equal(invoke(identityGuard, { user: { id: 'staff-1', roles: ['staff'] } }).statusCode, 403);
  assert.equal(invoke(noticeGuard, { user: { id: 'staff-1', roles: ['staff'] } }).nextCalled, true);
  assert.equal(invoke(noticeGuard, { user: { id: 'owner-1', roles: ['super_admin'] } }).nextCalled, true);
  assert.equal(invoke(roleGuard, { user: { id: 'admin-1', roles: ['admin'] } }).statusCode, 403);
  assert.equal(invoke(roleGuard, { user: { id: 'owner-1', roles: ['super_admin'] } }).nextCalled, true);
});

test('only identity-verified ASCOL students may create content', () => {
  const guard = requireVerifiedStudent;
  assert.equal(invoke(guard, {}).statusCode, 401);
  assert.equal(invoke(guard, {
    user: { id: 'student-1', roles: ['student'], studentVerificationStatus: 'pending' },
  }).statusCode, 403);
  assert.equal(invoke(guard, {
    user: { id: 'account-1', roles: ['member'], studentVerificationStatus: 'verified' },
  }).statusCode, 403);
  assert.equal(invoke(guard, {
    user: { id: 'student-1', roles: ['student'], studentVerificationStatus: 'verified' },
  }).nextCalled, true);
});

test('Supabase token is validated and role/verification state comes from the database', async () => {
  const profile = {
    display_name: 'Student',
    username: 'student_1',
    student_verification_status: 'verified',
  };
  const roleRows = [{ role: 'student' }];
  const supabase = {
    auth: {
      getUser: async (token) => ({
        data: { user: { id: 'auth-user-id', user_metadata: { display_name: 'Untrusted metadata' } } },
        error: token === 'valid-token' ? null : { status: 401 },
      }),
    },
    from() {
      const builder = {
        select() { return this; },
        eq() { return this; },
        maybeSingle: async () => ({ data: profile, error: null }),
        then(resolve, reject) {
          return Promise.resolve({ data: roleRows, error: null }).then(resolve, reject);
        },
      };
      return builder;
    },
  };
  const middleware = createSupabaseAuth(() => supabase, () => ({}));
  const req = {
    get: () => 'Bearer valid-token',
  };
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let nextCalled = false;
  await middleware(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.deepEqual(req.user, {
    id: 'auth-user-id',
    displayName: 'Student',
    username: 'student_1',
    college: '',
    joinedAt: '',
    avatarPath: '',
    roles: ['student'],
    studentVerificationStatus: 'verified',
  });
});

test('invalid Supabase bearer tokens are rejected before reaching protected routes', async () => {
  const middleware = createSupabaseAuth(
    () => ({
      auth: { getUser: async () => ({ data: { user: null }, error: { status: 401 } }) },
    }),
    () => ({})
  );
  const req = { get: () => 'Bearer expired-token' };
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let nextCalled = false;
  await middleware(req, res, () => { nextCalled = true; });
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.success, false);
  assert.equal(nextCalled, false);
});

test('controller derives authorship and strips private attribution from public data', async () => {
  const supabaseAdmin = createPostAdmin();
  const postResult = await invokeAsync(createPost, {
    user: { id: 'verified-user', displayName: 'Verified User', roles: ['student'] },
    supabaseAdmin,
    body: { content: 'hello', author: 'spoofed', role: 'admin' },
  });
  assert.equal(postResult.body.data.author, 'Verified User');
  assert.equal(postResult.body.data.role, 'Student');
  assert.equal(Object.hasOwn(postResult.body.data, 'createdBy'), false);

  const feedResult = await invokeAsync(getPosts, { supabaseAdmin });
  assert.equal(Object.hasOwn(feedResult.body.data[0], 'createdBy'), false);

  const likeResult = await invokeAsync(likePost, {
    user: { id: 'verified-user' },
    supabaseAdmin,
    params: { id: postResult.body.data.id },
  });
  assert.equal(Object.hasOwn(likeResult.body.data, 'createdBy'), false);
  assert.equal(likeResult.body.data.liked, true);

  const likedFeed = await invokeAsync(getPosts, {
    user: { id: 'verified-user' },
    supabaseAdmin,
  });
  assert.equal(likedFeed.body.data.find(({ id }) => id === postResult.body.data.id).liked, true);

  const confessionResult = await invokeAsync(createGroupPost, {
    user: { id: 'verified-user', roles: ['student'] },
    supabaseAdmin,
    params: { slug: 'confession' },
    body: { content: 'anonymous post', isAnonymous: false },
  });
  assert.equal(confessionResult.body.data.isAnonymous, true);
  assert.equal(confessionResult.body.data.author, '');
  assert.equal(Object.hasOwn(confessionResult.body.data, 'createdBy'), false);

  const confessionRead = await invokeAsync(getGroupPosts, {
    supabaseAdmin,
    params: { slug: 'confession' },
  });
  assert.equal(Object.hasOwn(confessionRead.body.data[0], 'createdBy'), false);

  const exploreCreate = await invokeAsync(createExploreItem, {
    user: { id: 'verified-user' },
    supabaseAdmin,
    body: { title: 'Talent', description: 'A description' },
  });
  assert.equal(exploreCreate.statusCode, 201);
  assert.equal(Object.hasOwn(exploreCreate.body.data, 'createdBy'), false);
  assert.equal(supabaseAdmin.tables.get('campus_explore_items')[0].created_by, 'verified-user');
  const exploreRead = await invokeAsync(getExploreItems, { supabaseAdmin });
  assert.equal(exploreRead.statusCode, 200);
  assert.equal(Object.hasOwn(exploreRead.body.data[0], 'createdBy'), false);
});

test('community post schemas validate structured fields and persist image attachments', async () => {
  const supabaseAdmin = createPostAdmin();
  const user = {
    id: 'community-author',
    displayName: 'Community Author',
    roles: ['student'],
  };
  supabaseAdmin.tables.get('profiles').push({
    id: user.id,
    display_name: user.displayName,
  });
  const poem = await invokeAsync(createGroupPost, {
    user,
    supabaseAdmin,
    params: { slug: 'writing-poetry' },
    body: {
      type: 'poem',
      title: 'Rain',
      content: 'A poem in a few lines.',
      fields: { authorName: 'A. Student', genre: 'Free verse' },
    },
  });
  assert.equal(poem.statusCode, 201);
  assert.equal(poem.body.data.type, 'poem');
  assert.equal(poem.body.data.isAnonymous, false);
  assert.equal(poem.body.data.author, user.displayName);
  assert.deepEqual(poem.body.data.fields, { authorName: 'A. Student', genre: 'Free verse' });
  assert.equal(Object.hasOwn(poem.body.data, 'createdBy'), false);
  assert.equal(supabaseAdmin.tables.get('campus_group_posts')[0].created_by, user.id);

  const anonymousPoem = await invokeAsync(createGroupPost, {
    user,
    supabaseAdmin,
    params: { slug: 'writing-poetry' },
    body: {
      type: 'poem',
      title: 'Untitled',
      content: 'A poem posted anonymously.',
      fields: {},
      isAnonymous: true,
    },
  });
  assert.equal(anonymousPoem.statusCode, 201);
  assert.equal(anonymousPoem.body.data.isAnonymous, true);
  assert.equal(anonymousPoem.body.data.author, '');

  const unsupportedField = await invokeAsync(createGroupPost, {
    user,
    supabaseAdmin,
    params: { slug: 'writing-poetry' },
    body: {
      type: 'poem',
      title: 'Rain',
      content: 'A poem in a few lines.',
      fields: { authorName: 'A. Student', inventedField: 'not allowed' },
    },
  });
  assert.equal(unsupportedField.statusCode, 400);

  const invalidVisibility = await invokeAsync(createGroupPost, {
    user,
    supabaseAdmin,
    params: { slug: 'writing-poetry' },
    body: {
      type: 'poem',
      title: 'Rain',
      content: 'A poem in a few lines.',
      fields: {},
      isAnonymous: 'sometimes',
    },
  });
  assert.equal(invalidVisibility.statusCode, 400);

  const missingRequiredField = await invokeAsync(createGroupPost, {
    user,
    supabaseAdmin,
    params: { slug: 'teaching-learning' },
    body: { type: 'study_question', title: 'Help', content: 'What is the answer?', fields: {} },
  });
  assert.equal(missingRequiredField.statusCode, 400);

  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=',
    'base64'
  );
  const codeHelp = await invokeAsync(createGroupPost, {
    user,
    supabaseAdmin,
    params: { slug: 'coding-tech' },
    body: {
      type: 'debugging_help',
      title: 'Unexpected output',
      content: 'The result differs from what I expected.',
      fields: { language: 'JavaScript' },
    },
    files: [{ mimetype: 'image/png', buffer: png }],
  });
  assert.equal(codeHelp.statusCode, 201);
  assert.equal(codeHelp.body.data.author, user.displayName);
  assert.match(codeHelp.body.data.mediaItems[0].url, /^https:\/\/storage\.example\/community-post-media\//);
  assert.equal(supabaseAdmin.uploads[0].bucket, 'community-post-media');

  const legacyPostId = '00000000-0000-4000-8000-000000000099';
  supabaseAdmin.tables.get('campus_group_posts').push({
    id: legacyPostId,
    group_slug: 'coding-tech',
    post_type: 'debugging_help',
    title: 'Older post',
    content: 'This post predates the public identity choice.',
    fields: {},
    attachments: [],
    is_anonymous: false,
    show_author: false,
    created_by: user.id,
    created_at: new Date().toISOString(),
  });
  const publicPosts = await invokeAsync(getGroupPosts, {
    supabaseAdmin,
    params: { slug: 'coding-tech' },
  });
  assert.equal(
    publicPosts.body.data.find(({ id }) => id === codeHelp.body.data.id).author,
    user.displayName
  );
  assert.equal(Object.hasOwn(publicPosts.body.data.find(({ id }) => id === codeHelp.body.data.id), 'createdBy'), false);
  assert.equal(publicPosts.body.data.find(({ id }) => id === legacyPostId).author, '');

  const reply = await invokeAsync(createGroupPostComment, {
    user,
    supabaseAdmin,
    params: { slug: 'coding-tech', postId: codeHelp.body.data.id },
    body: { content: 'Could you share the exact error message?' },
  });
  assert.equal(reply.statusCode, 201);
  assert.equal(reply.body.data.content, 'Could you share the exact error message?');
  assert.equal(Object.hasOwn(reply.body.data, 'createdBy'), false);

  const discussion = await invokeAsync(getGroupPostComments, {
    supabaseAdmin,
    params: { slug: 'coding-tech', postId: codeHelp.body.data.id },
  });
  assert.deepEqual(discussion.body.data.map(({ content }) => content), [
    'Could you share the exact error message?',
  ]);
  assert.equal(Object.hasOwn(discussion.body.data[0], 'createdBy'), false);

  const wrongGroup = await invokeAsync(getGroupPostComments, {
    supabaseAdmin,
    params: { slug: 'general', postId: codeHelp.body.data.id },
  });
  assert.equal(wrongGroup.statusCode, 404);

  const emptyReply = await invokeAsync(createGroupPostComment, {
    user,
    supabaseAdmin,
    params: { slug: 'coding-tech', postId: codeHelp.body.data.id },
    body: { content: '   ' },
  });
  assert.equal(emptyReply.statusCode, 400);

  const invalidAttachment = await invokeAsync(createGroupPost, {
    user,
    supabaseAdmin,
    params: { slug: 'coding-tech' },
    body: {
      type: 'debugging_help',
      title: 'Bad image',
      content: 'This image is not valid.',
      fields: {},
    },
    files: [{ mimetype: 'image/png', buffer: Buffer.from('not an image') }],
  });
  assert.equal(invalidAttachment.statusCode, 400);
});

test('community post chat persists history and validates private image messages', async () => {
  const supabaseAdmin = createPostAdmin();
  const user = { id: 'chat-participant', displayName: 'Chat Author', roles: ['admin'] };
  const postId = '00000000-0000-4000-8000-000000000099';
  supabaseAdmin.tables.get('profiles').push({
    id: user.id,
    display_name: user.displayName,
  });
  supabaseAdmin.tables.get('campus_group_posts').push({
    id: postId,
    group_slug: 'coding-tech',
    post_type: 'debugging_help',
    title: 'Help with an error',
    content: 'An older post.',
    fields: {},
    attachments: [],
    is_anonymous: false,
    created_by: 'another-user',
    created_at: '2026-01-01T00:00:00.000Z',
  });
  supabaseAdmin.tables.get('campus_group_post_comments').push({
    id: '00000000-0000-4000-8000-000000000011',
    post_id: postId,
    content: 'Earlier chat message',
    created_by: user.id,
    created_at: '2026-01-02T00:00:00.000Z',
    image_path: null,
    is_anonymous: true,
    anonymous_number: 1,
  });

  const history = await invokeAsync(getGroupPostChatMessages, {
    user,
    supabaseAdmin,
    params: { slug: 'coding-tech', postId },
  });
  assert.equal(history.statusCode, 200);
  assert.equal(history.body.data[0].content, 'Earlier chat message');
  assert.equal(history.body.data[0].isMine, true);
  assert.equal(history.body.data[0].authorLabel, 'Participant 1');
  assert.equal(Object.hasOwn(history.body.data[0], 'createdBy'), false);

  const textMessage = await invokeAsync(createGroupPostChatMessage, {
    user,
    supabaseAdmin,
    params: { slug: 'coding-tech', postId },
    body: { content: 'Here is a possible fix.' },
  });
  assert.equal(textMessage.statusCode, 201);
  assert.equal(textMessage.body.data.content, 'Here is a possible fix.');
  assert.equal(textMessage.body.data.authorLabel, 'Participant 1');
  assert.equal(textMessage.body.data.isMine, true);

  const publicMessage = await invokeAsync(createGroupPostChatMessage, {
    user,
    supabaseAdmin,
    params: { slug: 'coding-tech', postId },
    body: { content: 'I can help with that.', isAnonymous: false },
  });
  assert.equal(publicMessage.statusCode, 201);
  assert.equal(publicMessage.body.data.authorLabel, 'Chat Author');

  const secondAnonymousUser = { id: 'second-chat-participant', roles: ['student'] };
  const secondAnonymousMessage = await invokeAsync(createGroupPostChatMessage, {
    user: secondAnonymousUser,
    supabaseAdmin,
    params: { slug: 'coding-tech', postId },
    body: { content: 'I have another suggestion.', isAnonymous: true },
  });
  assert.equal(secondAnonymousMessage.statusCode, 201);
  assert.equal(secondAnonymousMessage.body.data.authorLabel, 'Participant 2');

  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=',
    'base64'
  );
  const imageMessage = await invokeAsync(createGroupPostChatMessage, {
    user,
    supabaseAdmin,
    params: { slug: 'coding-tech', postId },
    body: { content: '' },
    file: { mimetype: 'image/png', buffer: png, size: png.length },
  });
  assert.equal(imageMessage.statusCode, 201);
  assert.equal(imageMessage.body.data.content, '');
  assert.equal(imageMessage.body.data.authorLabel, 'Participant 1');
  assert.match(imageMessage.body.data.imageUrl, /^https:\/\/storage\.example\/group-chat-images\//);

  const imageRead = await invokeAsync(getGroupPostChatMessageImage, {
    user,
    supabaseAdmin,
    params: { slug: 'coding-tech', postId, messageId: imageMessage.body.data.id },
  });
  assert.equal(imageRead.statusCode, 200);
  assert.match(imageRead.body.data.imageUrl, /^https:\/\/storage\.example\/group-chat-images\//);

  const historyWithImage = await invokeAsync(getGroupPostChatMessages, {
    user,
    supabaseAdmin,
    params: { slug: 'coding-tech', postId },
  });
  assert.match(historyWithImage.body.data.at(-1).imageUrl, /^https:\/\/storage\.example\/group-chat-images\//);
  assert.equal(
    historyWithImage.body.data.find(({ content }) => content === 'I can help with that.').authorLabel,
    'Chat Author'
  );
  assert.equal(
    historyWithImage.body.data.find(({ content }) => content === 'I have another suggestion.').authorLabel,
    'Participant 2'
  );

  const wrongGroup = await invokeAsync(getGroupPostChatMessages, {
    user,
    supabaseAdmin,
    params: { slug: 'general', postId },
  });
  assert.equal(wrongGroup.statusCode, 404);

  const emptyMessage = await invokeAsync(createGroupPostChatMessage, {
    user,
    supabaseAdmin,
    params: { slug: 'coding-tech', postId },
    body: { content: '  ' },
  });
  assert.equal(emptyMessage.statusCode, 400);

  const longMessage = await invokeAsync(createGroupPostChatMessage, {
    user,
    supabaseAdmin,
    params: { slug: 'coding-tech', postId },
    body: { content: 'a'.repeat(2001) },
  });
  assert.equal(longMessage.statusCode, 400);

  const invalidVisibility = await invokeAsync(createGroupPostChatMessage, {
    user,
    supabaseAdmin,
    params: { slug: 'coding-tech', postId },
    body: { content: 'I cannot choose an invalid identity.', isAnonymous: 'sometimes' },
  });
  assert.equal(invalidVisibility.statusCode, 400);

  const invalidImage = await invokeAsync(createGroupPostChatMessage, {
    user,
    supabaseAdmin,
    params: { slug: 'coding-tech', postId },
    body: { content: '' },
    file: { mimetype: 'image/png', buffer: Buffer.from('not an image'), size: 12 },
  });
  assert.equal(invalidImage.statusCode, 400);
});

test('image posts reject unsupported image data and empty posts', async () => {
  const emptyPost = await invokeAsync(createPost, {
    user: { id: 'verified-user', displayName: 'Verified User', roles: ['student'] },
    body: { content: '' },
  });
  assert.equal(emptyPost.statusCode, 400);

  const invalidImagePost = await invokeAsync(createPost, {
    user: { id: 'verified-user', displayName: 'Verified User', roles: ['student'] },
    supabaseAdmin: createPostAdmin(),
    body: { content: '' },
    file: { mimetype: 'image/jpeg', buffer: Buffer.from('not actually an image') },
  });
  assert.equal(invalidImagePost.statusCode, 400);
});

test('stories are independent of posts, return their media, and expire after 24 hours', async () => {
  const supabaseAdmin = createPostAdmin();
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=',
    'base64'
  );
  const user = { id: 'story-owner', displayName: 'Story Owner', roles: ['student'] };
  const cloudinaryStorage = {
    async uploadPublicMedia({ publicId }) {
      return `https://cdn.example/${publicId}`;
    },
  };
  const postResult = await invokeAsync(createPost, {
    user,
    supabaseAdmin,
    body: { content: 'This is only a post' },
  });
  const storyResult = await invokeAsync(createStory, {
    user,
    supabaseAdmin,
    cloudinaryStorage,
    body: { content: 'Photo story', audience: 'everyone' },
    file: { mimetype: 'image/png', size: png.length, buffer: png },
  });

  assert.equal(storyResult.statusCode, 201);
  assert.match(storyResult.body.data.mediaUrl, /^https:\/\/cdn\.example\//);
  const storyRecord = supabaseAdmin.tables.get('campus_stories')[0];
  assert.equal(Date.parse(storyRecord.expires_at) - Date.parse(storyRecord.created_at), 24 * 60 * 60 * 1000);

  const feed = await invokeAsync(getStories, { supabaseAdmin });
  assert.deepEqual(feed.body.data.map(({ id }) => id), [storyResult.body.data.id]);
  assert.notEqual(feed.body.data[0].id, postResult.body.data.id);
  assert.equal(Object.hasOwn(feed.body.data[0], 'createdBy'), false);
  assert.equal(Object.hasOwn(feed.body.data[0], 'mediaPath'), false);
  assert.equal(feed.body.data[0].mediaUrl, storyResult.body.data.mediaUrl);
});

test('public post media stores a permanent URL while friends-only media stays private', async () => {
  const supabaseAdmin = createPostAdmin();
  const cloudinaryUploads = [];
  const cloudinaryDeletes = [];
  const cloudinaryStorage = {
    async uploadPublicMedia(media) {
      cloudinaryUploads.push(media);
      return `https://cdn.example/${media.publicId}`;
    },
    async deletePublicMedia(publicId, mediaType) {
      cloudinaryDeletes.push({ publicId, mediaType });
    },
  };
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=',
    'base64'
  );
  const publicOwner = { id: 'public-media-owner', displayName: 'Public Owner', roles: ['student'] };
  const publicPost = await invokeAsync(createPost, {
    user: publicOwner,
    supabaseAdmin,
    cloudinaryStorage,
    body: { content: 'Public photo', audience: 'everyone' },
    file: { mimetype: 'image/png', size: png.length, buffer: png },
  });
  assert.equal(publicPost.statusCode, 201);
  assert.equal(cloudinaryUploads.length, 1);
  assert.equal(cloudinaryUploads[0].contentType, 'image/png');
  assert.equal(supabaseAdmin.uploads.length, 0);
  assert.equal(supabaseAdmin.tables.get('campus_posts')[0].media_provider, 'cloudinary');
  assert.equal(
    supabaseAdmin.tables.get('campus_posts')[0].media_url,
    publicPost.body.data.mediaUrl
  );
  assert.match(publicPost.body.data.mediaUrl, /^https:\/\/cdn\.example\//);
  const publicMediaPath = supabaseAdmin.tables.get('campus_posts')[0].media_path;

  const friendsOwner = { id: 'friends-media-owner', displayName: 'Friends Owner', roles: ['student'] };
  const friendsPost = await invokeAsync(createPost, {
    user: friendsOwner,
    supabaseAdmin,
    body: { content: 'Friends photo', audience: 'friends' },
    file: { mimetype: 'image/png', size: png.length, buffer: png },
  });
  assert.equal(friendsPost.statusCode, 201);
  assert.equal(supabaseAdmin.uploads[0].bucket, 'post-images');
  assert.equal(supabaseAdmin.tables.get('campus_posts')[1].media_provider, 'supabase');
  assert.equal(supabaseAdmin.tables.get('campus_posts')[1].media_url, null);
  assert.match(friendsPost.body.data.mediaUrl, /^https:\/\/storage\.example\/post-images\//);

  const publicFeed = await invokeAsync(getPosts, { supabaseAdmin });
  assert.ok(publicFeed.body.data.some(({ id }) => id === publicPost.body.data.id));
  assert.ok(!publicFeed.body.data.some(({ id }) => id === friendsPost.body.data.id));

  const friendsFeed = await invokeAsync(getPosts, {
    user: { id: 'accepted-friend' },
    supabaseAdmin,
    supabaseUserClient: friendClientFor(['friends-media-owner']),
  });
  assert.ok(friendsFeed.body.data.some(({ id }) => id === friendsPost.body.data.id));

  const audienceChange = await invokeAsync(updatePost, {
    user: publicOwner,
    supabaseAdmin,
    params: { id: publicPost.body.data.id },
    body: { content: 'Public photo', audience: 'friends' },
  });
  assert.equal(audienceChange.statusCode, 400);

  const deleted = await invokeAsync(deletePost, {
    user: publicOwner,
    supabaseAdmin,
    cloudinaryStorage,
    params: { id: publicPost.body.data.id },
  });
  assert.equal(deleted.statusCode, 200);
  assert.deepEqual(cloudinaryDeletes, [{ publicId: publicMediaPath, mediaType: 'image/png' }]);
});

test('friends-only posts are hidden from non-friends and visible to accepted friends', async () => {
  const supabaseAdmin = createPostAdmin();
  const owner = { id: 'post-owner', displayName: 'Post Owner', roles: ['student'] };
  const created = await invokeAsync(createPost, {
    user: owner,
    supabaseAdmin,
    body: { content: 'friends-only test', audience: 'friends' },
  });
  assert.equal(created.statusCode, 201);

  const nonFriendFeed = await invokeAsync(getPosts, {
    user: { id: 'unrelated-user' },
    supabaseAdmin,
    supabaseUserClient: friendClientFor(),
  });
  assert.equal(nonFriendFeed.body.data.some(({ id }) => id === created.body.data.id), false);

  const friendFeed = await invokeAsync(getPosts, {
    user: { id: 'accepted-friend' },
    supabaseAdmin,
    supabaseUserClient: friendClientFor(['post-owner']),
  });
  assert.equal(friendFeed.body.data.some(({ id }) => id === created.body.data.id), true);

  const ownerFeed = await invokeAsync(getPosts, {
    user: owner,
    supabaseAdmin,
    supabaseUserClient: friendClientFor(),
  });
  assert.equal(ownerFeed.body.data.find(({ id }) => id === created.body.data.id).isOwner, true);
});

test('comments are limited to viewers of the post and update the feed count', async () => {
  const supabaseAdmin = createPostAdmin();
  const created = await invokeAsync(createPost, {
    user: { id: 'comment-post-owner', displayName: 'Post Owner', roles: ['student'] },
    supabaseAdmin,
    body: { content: 'Commentable post', audience: 'friends' },
  });
  const params = { id: created.body.data.id };
  const blocked = await invokeAsync(createPostComment, {
    user: { id: 'comment-outsider', displayName: 'Outsider' },
    supabaseAdmin,
    supabaseUserClient: friendClientFor(),
    params,
    body: { content: 'Should not be visible' },
  });
  assert.equal(blocked.statusCode, 404);

  const added = await invokeAsync(createPostComment, {
    user: { id: 'comment-friend', displayName: 'Accepted Friend', avatarPath: 'friend/avatar' },
    supabaseAdmin,
    supabaseUserClient: friendClientFor(['comment-post-owner']),
    params,
    body: { content: '  Looks great!  ' },
  });
  assert.equal(added.statusCode, 201);
  assert.equal(added.body.data.comment.author, 'Accepted Friend');
  assert.equal(added.body.data.comment.content, 'Looks great!');
  assert.equal(added.body.data.commentCount, 1);

  const comments = await invokeAsync(getPostComments, {
    user: { id: 'comment-friend' },
    supabaseAdmin,
    supabaseUserClient: friendClientFor(['comment-post-owner']),
    params,
  });
  assert.equal(comments.body.data.length, 1);

  const feed = await invokeAsync(getPosts, {
    user: { id: 'comment-post-owner' },
    supabaseAdmin,
    supabaseUserClient: friendClientFor(),
  });
  assert.equal(feed.body.data.find(({ id }) => id === params.id).commentCount, 1);
});

test('saved and not-recommended post choices persist for the viewer', async () => {
  const supabaseAdmin = createPostAdmin();
  const viewer = { id: 'feed-preference-user' };
  const created = await invokeAsync(createPost, {
    user: { id: 'feed-preference-author', displayName: 'Author', roles: ['student'] },
    supabaseAdmin,
    body: { content: 'Keep or hide this post' },
  });
  const params = { id: created.body.data.id };

  const saved = await invokeAsync(savePost, {
    user: viewer,
    supabaseAdmin,
    params,
    body: { saved: true },
  });
  assert.equal(saved.body.data.saved, true);
  const savedFeed = await invokeAsync(getPosts, { user: viewer, supabaseAdmin });
  assert.equal(savedFeed.body.data[0].saved, true);

  const hidden = await invokeAsync(hidePost, { user: viewer, supabaseAdmin, params });
  assert.equal(hidden.body.data.hidden, true);
  const hiddenFeed = await invokeAsync(getPosts, { user: viewer, supabaseAdmin });
  assert.equal(hiddenFeed.body.data.some(({ id }) => id === params.id), false);

  const restored = await invokeAsync(restoreHiddenPost, { user: viewer, supabaseAdmin, params });
  assert.equal(restored.body.data.hidden, false);
  const restoredFeed = await invokeAsync(getPosts, { user: viewer, supabaseAdmin });
  assert.equal(restoredFeed.body.data[0].saved, true);
});

test('post updates and deletes are restricted to the author', async () => {
  const supabaseAdmin = createPostAdmin();
  const created = await invokeAsync(createPost, {
    user: { id: 'post-control-owner', displayName: 'Owner', roles: ['student'] },
    supabaseAdmin,
    body: { content: 'original post', description: 'original details' },
  });
  const params = { id: created.body.data.id };

  const unauthorizedUpdate = await invokeAsync(updatePost, {
    user: { id: 'different-user' },
    supabaseAdmin,
    params,
    body: { content: 'changed by someone else' },
  });
  assert.equal(unauthorizedUpdate.statusCode, 403);

  const updated = await invokeAsync(updatePost, {
    user: { id: 'post-control-owner' },
    supabaseAdmin,
    params,
    body: { content: 'edited post', description: 'edited details', audience: 'friends' },
  });
  assert.equal(updated.body.data.content, 'edited post');
  assert.equal(updated.body.data.description, 'edited details');
  assert.equal(updated.body.data.audience, 'friends');
  assert.equal(updated.body.data.isOwner, true);

  const legacyUpdate = await invokeAsync(updatePost, {
    user: { id: 'post-control-owner' },
    supabaseAdmin,
    params,
    body: { content: 'legacy client edit', audience: 'everyone' },
  });
  assert.equal(legacyUpdate.body.data.description, 'edited details');

  const unauthorizedDelete = await invokeAsync(deletePost, {
    user: { id: 'different-user' },
    supabaseAdmin,
    params,
  });
  assert.equal(unauthorizedDelete.statusCode, 403);

  const deleted = await invokeAsync(deletePost, {
    user: { id: 'post-control-owner' },
    supabaseAdmin,
    params,
  });
  assert.equal(deleted.body.success, true);
});

test('friend requests use the authenticated user and only recipients may respond', async () => {
  const requesterId = '11111111-1111-4111-8111-111111111111';
  const recipientId = '22222222-2222-4222-8222-222222222222';
  let insertedRequest;
  const insertClient = {
    from() {
      return {
        insert(record) {
          insertedRequest = record;
          return this;
        },
        select() { return this; },
        single: async () => ({
          data: { id: 'request-id', status: 'pending', created_at: 'now' },
          error: null,
        }),
      };
    },
  };
  const sent = await invokeAsync(sendFriendRequest, {
    user: { id: requesterId },
    supabaseUserClient: insertClient,
    body: { recipientId, requesterId: 'spoofed-requester' },
  });
  assert.equal(sent.statusCode, 201);
  assert.deepEqual(insertedRequest, { requester_id: requesterId, recipient_id: recipientId });

  const filters = [];
  const responseClient = {
    from() {
      return {
        update() { return this; },
        eq(column, value) {
          filters.push([column, value]);
          return this;
        },
        select() { return this; },
        maybeSingle: async () => ({ data: { id: 'request-id', status: 'accepted' }, error: null }),
      };
    },
  };
  const accepted = await invokeAsync(respondToFriendRequest, {
    user: { id: recipientId },
    supabaseUserClient: responseClient,
    params: { id: 'request-id' },
    body: { status: 'accepted' },
  });
  assert.equal(accepted.body.data.status, 'accepted');
  assert.deepEqual(filters, [
    ['id', 'request-id'],
    ['recipient_id', recipientId],
    ['status', 'pending'],
  ]);
});

test('profile updates allow clearing a bio and restrict avatar paths to the account owner', async () => {
  let persistedUpdates;
  const supabaseUserClient = {
    from() {
      return {
        update(updates) {
          persistedUpdates = updates;
          return this;
        },
        eq() { return this; },
        select() { return this; },
        maybeSingle: async () => ({
          data: {
            display_name: 'Student',
            program: 'Science',
            college: 'Amrit Science Campus',
            bio: '',
            avatar_path: 'student-1/avatar',
            student_verification_status: 'verified',
          },
          error: null,
        }),
      };
    },
  };
  const updated = await invokeAsync(updateProfile, {
    user: { id: 'student-1' },
    supabaseUserClient,
    supabaseAdmin: createPostAdmin(),
    body: { bio: '', username: 'New_Student.1', avatarPath: 'student-1/avatar' },
  });

  assert.equal(updated.body.success, true);
  assert.equal(updated.body.data.bio, '');
  assert.deepEqual(persistedUpdates, {
    username: 'new_student.1',
    bio: '',
    avatar_path: 'student-1/avatar',
  });

  const invalidUsername = await invokeAsync(updateProfile, {
    user: { id: 'student-1' },
    body: { username: 'not a valid handle' },
  });
  assert.equal(invalidUsername.statusCode, 400);

  const rejected = await invokeAsync(updateProfile, {
    user: { id: 'student-1' },
    body: { avatarPath: 'another-user/avatar' },
  });
  assert.equal(rejected.statusCode, 400);
  assert.equal(rejected.body.success, false);
});

test('profile pictures require matching image signatures and are uploaded by the API', async () => {
  const supabaseAdmin = createPostAdmin();
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=',
    'base64'
  );
  const supabaseUserClient = {
    from() {
      return {
        update() { return this; },
        eq() { return this; },
        select() { return this; },
        maybeSingle: async () => ({
          data: {
            display_name: 'Student',
            username: 'student_1',
            program: 'Science',
            college: 'Amrit Science Campus',
            bio: '',
            avatar_path: 'student-1/avatar',
            student_verification_status: 'verified',
            created_at: '2024-01-01T00:00:00.000Z',
          },
          error: null,
        }),
      };
    },
  };
  const invalidImage = await invokeAsync(updateProfile, {
    user: { id: 'student-1' },
    supabaseAdmin,
    supabaseUserClient,
    body: { bio: 'Updated bio' },
    file: { mimetype: 'image/png', buffer: Buffer.from('not an image') },
  });
  assert.equal(invalidImage.statusCode, 400);
  assert.equal(supabaseAdmin.uploads.length, 0);

  const uploaded = await invokeAsync(updateProfile, {
    user: { id: 'student-1' },
    supabaseAdmin,
    supabaseUserClient,
    body: { bio: 'Updated bio' },
    file: { mimetype: 'image/png', size: png.length, buffer: png },
  });
  assert.equal(uploaded.statusCode, 200);
  assert.equal(uploaded.body.data.avatarPath, 'student-1/avatar');
  assert.deepEqual(supabaseAdmin.uploads[0], {
    bucket: 'profile-pictures',
    path: 'student-1/avatar',
  });
});

test('profile summaries skip post queries unless the profile page requests posts', async () => {
  const profileClient = {
    from(table) {
      assert.equal(table, 'profiles');
      return {
        select() { return this; },
        eq() { return this; },
        maybeSingle: async () => ({
          data: {
            display_name: 'Student',
            program: 'Science',
            college: 'Amrit',
            bio: '',
            avatar_path: null,
            student_verification_status: 'verified',
          },
          error: null,
        }),
      };
    },
  };
  let postQueries = 0;
  const supabaseAdmin = {
    ...createPostAdmin(),
    from(table) {
      if (table === 'campus_posts') postQueries += 1;
      return this.postAdmin.from(table);
    },
  };
  supabaseAdmin.postAdmin = createPostAdmin();

  const summary = await invokeAsync(getProfile, {
    user: { id: 'profile-summary-user' },
    supabaseUserClient: profileClient,
    supabaseAdmin,
    query: { includePosts: 'false' },
  });
  assert.equal(summary.body.success, true);
  assert.deepEqual(summary.body.data.posts, []);
  assert.equal(postQueries, 0);

  const fullProfile = await invokeAsync(getProfile, {
    user: {
      id: 'profile-summary-user',
      roles: ['student', 'admin', 'staff', 'verification_reviewer'],
    },
    supabaseUserClient: profileClient,
    supabaseAdmin,
    query: {},
  });
  assert.equal(fullProfile.body.success, true);
  assert.deepEqual(fullProfile.body.data.posts, []);
  assert.equal(postQueries, 1);
  assert.equal(fullProfile.body.data.followersCount, 0);
  assert.equal(fullProfile.body.data.followingCount, 0);
  assert.deepEqual(fullProfile.body.data.roles, ['student', 'admin', 'staff']);

  const unavailableAdmin = createPostAdmin();
  const adminFrom = unavailableAdmin.from.bind(unavailableAdmin);
  unavailableAdmin.from = (table) => {
    if (table !== 'campus_follows') return adminFrom(table);
    return {
      select() { return this; },
      eq() { return this; },
      then(resolve, reject) {
        return Promise.resolve({ data: null, error: new Error('follow schema unavailable') })
          .then(resolve, reject);
      },
    };
  };
  const profileWithoutFollowSchema = await invokeAsync(getProfile, {
    user: { id: 'profile-summary-user' },
    supabaseUserClient: profileClient,
    supabaseAdmin: unavailableAdmin,
    query: {},
  });
  assert.equal(profileWithoutFollowSchema.body.success, true);
  assert.equal(profileWithoutFollowSchema.body.data.connectionCountsAvailable, false);
  assert.equal(profileWithoutFollowSchema.body.data.followersCount, null);
});

test('public profiles include only posts visible to the requesting user', async () => {
  const authorId = '00000000-0000-4000-8000-000000000101';
  const viewerId = '00000000-0000-4000-8000-000000000102';
  const supabaseAdmin = createPostAdmin();
  supabaseAdmin.tables.get('profiles').push({
    id: authorId,
    display_name: 'Post Author',
    username: 'post_author',
    program: 'Physics',
    college: 'Amrit',
    bio: 'A public bio',
    avatar_path: 'author/avatar',
    student_verification_status: 'verified',
    created_at: '2026-01-01T00:00:00.000Z',
  });
  supabaseAdmin.tables.get('campus_posts').push(
    {
      id: '00000000-0000-4000-8000-000000000201',
      author_id: authorId,
      author_name: 'Post Author',
      content: 'Public post',
      audience: 'everyone',
      created_at: '2026-02-02T00:00:00.000Z',
    },
    {
      id: '00000000-0000-4000-8000-000000000202',
      author_id: authorId,
      author_name: 'Post Author',
      content: 'Friends-only post',
      audience: 'friends',
      created_at: '2026-02-01T00:00:00.000Z',
    }
  );

  const response = await invokeAsync(getPublicProfile, {
    user: { id: viewerId },
    params: { id: authorId },
    supabaseAdmin,
    supabaseUserClient: friendClientFor([]),
  });

  assert.equal(response.body.success, true);
  assert.equal(response.body.data.name, 'Post Author');
  assert.equal(response.body.data.username, 'post_author');
  assert.deepEqual(response.body.data.posts.map(({ content }) => content), ['Public post']);
  assert.equal(Object.hasOwn(response.body.data.posts[0], 'createdBy'), false);

  const invalidId = await invokeAsync(getPublicProfile, {
    user: { id: viewerId },
    params: { id: 'invalid' },
    supabaseAdmin,
  });
  assert.equal(invalidId.statusCode, 400);
});

test('profile connections return only the selected account relationships', async () => {
  const supabaseAdmin = createPostAdmin();
  supabaseAdmin.tables.get('campus_follows').push({
    follower_id: 'follower-1',
    followed_id: 'profile-owner',
    is_favorite: false,
    created_at: '2026-01-02T03:04:05.000Z',
  });
  supabaseAdmin.tables.get('profiles').push({
    id: 'follower-1',
    display_name: 'Follower One',
    username: 'follower_one',
    avatar_path: 'follower-1/avatar',
    college: 'Amrit Science Campus',
    student_verification_status: 'verified',
  });

  const followers = await invokeAsync(getProfileConnections, {
    user: { id: 'profile-owner' },
    supabaseAdmin,
    query: { type: 'followers' },
  });
  assert.equal(followers.body.success, true);
  assert.deepEqual(followers.body.data, [{
    userId: 'follower-1',
    name: 'Follower One',
    username: 'follower_one',
    avatarPath: 'follower-1/avatar',
    college: 'Amrit Science Campus',
    verified: true,
    since: '2026-01-02T03:04:05.000Z',
    favorite: false,
  }]);

  const invalidType = await invokeAsync(getProfileConnections, {
    user: { id: 'profile-owner' },
    supabaseAdmin,
    query: { type: 'friends' },
  });
  assert.equal(invalidType.statusCode, 400);
});

test('saved posts include visible posts with persisted viewer preferences', async () => {
  const supabaseAdmin = createPostAdmin();
  supabaseAdmin.tables.get('campus_posts').push({
    id: 'saved-post-1',
    author_id: 'post-author',
    author_name: 'Post Author',
    author_username: 'post_author',
    author_verified: true,
    author_college: 'Amrit Science Campus',
    content: 'A saved campus post',
    audience: 'everyone',
    likes_count: 7,
    comments_count: 2,
    created_at: '2026-01-02T03:04:05.000Z',
  });
  supabaseAdmin.tables.get('campus_saved_posts').push({
    user_id: 'profile-owner',
    post_id: 'saved-post-1',
    collection_id: null,
    created_at: '2026-01-03T03:04:05.000Z',
  });
  supabaseAdmin.tables.get('campus_post_likes').push({
    user_id: 'profile-owner',
    post_id: 'saved-post-1',
  });

  const result = await invokeAsync(getSavedPosts, {
    user: { id: 'profile-owner' },
    supabaseAdmin,
    supabaseUserClient: friendClientFor(),
  });
  assert.equal(result.body.success, true);
  assert.equal(result.body.data.length, 1);
  assert.equal(result.body.data[0].id, 'saved-post-1');
  assert.equal(result.body.data[0].content, 'A saved campus post');
  assert.equal(result.body.data[0].liked, true);
  assert.equal(result.body.data[0].saved, true);
});

test('posts persist ordered carousel media and account card metadata', async () => {
  const supabaseAdmin = createPostAdmin();
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=',
    'base64'
  );
  const result = await invokeAsync(createPost, {
    user: {
      id: 'carousel-owner',
      displayName: 'Carousel Owner',
      username: 'carousel_owner',
      college: 'Amrit Science Campus',
      joinedAt: '2024-01-01T00:00:00.000Z',
      studentVerificationStatus: 'verified',
      roles: ['student'],
    },
    supabaseAdmin,
    cloudinaryStorage: {
      async uploadPublicMedia({ publicId }) {
        return `https://cdn.example/${publicId}`;
      },
    },
    body: {
      content: 'Campus day #friends',
      description: 'A separate post description.',
      location: 'Campus',
      audioLabel: 'Campus radio',
      audience: 'everyone',
    },
    files: [
      { mimetype: 'image/png', size: png.length, buffer: png },
      { mimetype: 'image/png', size: png.length, buffer: png },
    ],
  });

  assert.equal(result.statusCode, 201);
  assert.deepEqual(result.body.data.mediaItems.map(({ position }) => position), [0, 1]);
  assert.equal(result.body.data.mediaItems.length, 2);
  assert.equal(result.body.data.username, 'carousel_owner');
  assert.equal(result.body.data.content, 'Campus day #friends');
  assert.equal(result.body.data.description, 'A separate post description.');
  assert.equal(result.body.data.authorVerified, true);
  assert.equal(result.body.data.location, 'Campus');
  assert.equal(result.body.data.audioLabel, 'Campus radio');
  assert.equal(supabaseAdmin.tables.get('campus_post_media').length, 2);
});

test('a description can create a text-only post without a caption', async () => {
  const result = await invokeAsync(createPost, {
    user: { id: 'description-owner', displayName: 'Description Owner', roles: ['student'] },
    supabaseAdmin: createPostAdmin(),
    body: { content: '', description: 'Details without a caption.' },
  });

  assert.equal(result.statusCode, 201);
  assert.equal(result.body.data.content, '');
  assert.equal(result.body.data.description, 'Details without a caption.');
});

test('comment replies and comment likes persist with the post', async () => {
  const supabaseAdmin = createPostAdmin();
  const post = await invokeAsync(createPost, {
    user: { id: 'comment-owner', displayName: 'Post Owner', roles: ['student'] },
    supabaseAdmin,
    body: { content: 'A post with replies' },
  });
  const params = { id: post.body.data.id };
  const parent = await invokeAsync(createPostComment, {
    user: { id: 'commenter', displayName: 'Commenter' },
    supabaseAdmin,
    params,
    body: { content: 'Top level comment' },
  });
  const reply = await invokeAsync(createPostComment, {
    user: { id: 'reply-author', displayName: 'Reply author' },
    supabaseAdmin,
    params,
    body: { content: 'A reply', parentCommentId: parent.body.data.comment.id },
  });
  assert.equal(reply.statusCode, 201);

  const liked = await invokeAsync(likePostComment, {
    user: { id: 'comment-liker' },
    supabaseAdmin,
    params: { ...params, commentId: reply.body.data.comment.id },
  });
  assert.deepEqual(liked.body.data, {
    commentId: reply.body.data.comment.id,
    liked: true,
    likes: 1,
  });

  const comments = await invokeAsync(getPostComments, {
    user: { id: 'comment-viewer' },
    supabaseAdmin,
    params,
  });
  assert.equal(comments.body.data[0].replies[0].content, 'A reply');
  assert.equal(comments.body.data[0].replies[0].likes, 1);
});

test('saved collections, friend shares, and follow preferences are database-backed', async () => {
  const supabaseAdmin = createPostAdmin();
  const ownerId = '00000000-0000-4000-8000-000000000101';
  const viewerId = '00000000-0000-4000-8000-000000000102';
  const post = await invokeAsync(createPost, {
    user: { id: ownerId, displayName: 'Post Owner', roles: ['student'] },
    supabaseAdmin,
    body: { content: 'Shareable campus post' },
  });
  const collection = await invokeAsync(createSavedCollection, {
    user: { id: viewerId },
    supabaseAdmin,
    body: { name: 'Campus inspiration' },
  });
  const saved = await invokeAsync(savePost, {
    user: { id: viewerId },
    supabaseAdmin,
    params: { id: post.body.data.id },
    body: { saved: true, collectionId: collection.body.data.id },
  });
  assert.equal(saved.body.data.saved, true);
  assert.equal(supabaseAdmin.tables.get('campus_saved_posts')[0].collection_id, collection.body.data.id);

  const shared = await invokeAsync(sharePostWithFriends, {
    user: { id: ownerId },
    supabaseAdmin,
    supabaseUserClient: friendClientFor([viewerId]),
    params: { id: post.body.data.id },
    body: { recipientIds: [viewerId], message: 'Take a look' },
  });
  assert.equal(shared.statusCode, 201);
  assert.equal(supabaseAdmin.tables.get('campus_post_shares')[0].message, 'Take a look');
  const received = await invokeAsync(getPostShares, {
    user: { id: viewerId },
    supabaseAdmin,
    params: {},
  });
  assert.equal(received.body.data[0].post.id, post.body.data.id);

  const followed = await invokeAsync(setFollowing, {
    user: { id: viewerId },
    supabaseAdmin,
    params: { id: ownerId },
    body: { following: true },
  });
  const favorited = await invokeAsync(setFavorite, {
    user: { id: viewerId },
    supabaseAdmin,
    params: { id: ownerId },
    body: { favorite: true },
  });
  assert.equal(followed.body.data.following, true);
  assert.equal(favorited.body.data.favorite, true);
  assert.equal(supabaseAdmin.tables.get('campus_follows')[0].is_favorite, true);
});

test('CORS only reflects configured development origin', async () => {
  const base = await baseUrl;
  const allowed = await fetch(`${base}/api/groups`, {
    headers: { Origin: 'http://localhost:5173' },
  });
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://localhost:5173');

  const blocked = await fetch(`${base}/api/groups`, {
    headers: { Origin: 'https://untrusted.example' },
  });
  assert.equal(blocked.headers.get('access-control-allow-origin'), null);
});

test('request parser rejects malformed and oversized JSON', async () => {
  const base = await baseUrl;
  const malformed = await fetch(`${base}/api/posts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{',
  });
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).success, false);

  const oversized = await fetch(`${base}/api/posts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: 'x'.repeat(40_000) }),
  });
  assert.equal(oversized.status, 413);
  assert.equal((await oversized.json()).success, false);
});
